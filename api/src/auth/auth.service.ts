// Registration, login and the refresh-token flow. The access token (15 min) lives only in the
// browser's memory; the refresh token (7 days) lives in an httpOnly cookie and is stored here
// only as a SHA-256 hash, so a leaked database can't be used to log in.
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { sha256 } from '../common/hash';
import { EnvironmentVariables } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';
import { AcceptInviteDto, LoginDto, RegisterDto } from './auth.dto';

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_TOKEN_TTL = '15m';

const sessionUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  businessId: true,
  business: { select: { name: true } },
} as const;

type SessionUser = { id: string; name: string; email: string; role: Role; businessId: string; business: { name: string } };

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; email: string; role: Role; businessId: string; businessName: string };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async register(dto: RegisterDto): Promise<Session> {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    // The business and its owner are created together: if creating the user fails
    // (for example, the email is taken), the business is rolled back too.
    const owner = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({ data: { name: dto.businessName } });
      return tx.user.create({
        data: { businessId: business.id, name: dto.name, email: dto.email, passwordHash, role: Role.OWNER },
        select: sessionUserSelect,
      });
    });
    return this.createSession(owner);
  }

  async login(dto: LoginDto): Promise<Session> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { ...sessionUserSelect, passwordHash: true },
    });
    // Same message for "no such email" and "wrong password", so nobody can probe which emails exist.
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is wrong');
    }
    if (!user.isActive) throw new UnauthorizedException('This account has been deactivated');
    return this.createSession(user);
  }

  /** Swaps a valid refresh token for a new pair. The old token is revoked (rotation). */
  async refresh(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw new UnauthorizedException('Please log in');
    try {
      await this.jwt.verifyAsync(refreshToken, { secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }) });
    } catch {
      throw new UnauthorizedException('Your session has expired');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: { select: sessionUserSelect } },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Your session has expired');
    }

    // updateMany with revokedAt: null means only one request can use this token, even if two
    // tabs try to refresh at the same moment.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new UnauthorizedException('Your session has expired');

    return this.createSession(stored.user);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: sessionUserSelect });
    return this.toPublicUser(user);
  }

  /** Lets the accept-invite page show which shop and email the invite is for. */
  async getInvite(token: string) {
    const invite = await this.findOpenInvite(token);
    return { email: invite.email, businessName: invite.business.name };
  }

  async acceptInvite(dto: AcceptInviteDto): Promise<Session> {
    const invite = await this.findOpenInvite(dto.token);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.$transaction(async (tx) => {
      // Mark the invite used first; if another request already used it, count is 0 and we stop.
      const { count } = await tx.invite.updateMany({
        where: { id: invite.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (count === 0) throw new BadRequestException('This invite has already been used');
      return tx.user.create({
        data: { businessId: invite.businessId, email: invite.email, name: dto.name, passwordHash, role: Role.STAFF },
        select: sessionUserSelect,
      });
    });
    return this.createSession(user);
  }

  private async findOpenInvite(token: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { tokenHash: sha256(token) },
      include: { business: { select: { name: true } } },
    });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      throw new BadRequestException('This invite link is invalid or has expired');
    }
    return invite;
  }

  private async createSession(user: SessionUser): Promise<Session> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, businessId: user.businessId, role: user.role },
      { secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }), expiresIn: ACCESS_TOKEN_TTL },
    );
    // jwtid makes every refresh token unique, even two issued in the same second.
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id },
      { secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }), expiresIn: REFRESH_TOKEN_TTL_MS / 1000, jwtid: randomUUID() },
    );
    await this.prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS) },
    });
    return { accessToken, refreshToken, user: this.toPublicUser(user) };
  }

  private toPublicUser(user: SessionUser): Session['user'] {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      businessId: user.businessId,
      businessName: user.business.name,
    };
  }
}
