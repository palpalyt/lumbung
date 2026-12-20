// The owner's team: list members, invite staff by email, and deactivate or reactivate them.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/auth-user';
import { randomToken, sha256 } from '../common/hash';
import { pageArgs, paginated, PaginationQueryDto } from '../common/pagination';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async list(user: AuthUser, query: PaginationQueryDto) {
    const where = { businessId: user.businessId };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  async listPendingInvites(user: AuthUser, query: PaginationQueryDto) {
    const where = { businessId: user.businessId, acceptedAt: null, expiresAt: { gt: new Date() } };
    const [data, total] = await Promise.all([
      this.prisma.invite.findMany({
        where,
        select: { id: true, email: true, expiresAt: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.invite.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  async invite(owner: AuthUser, email: string) {
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException('Someone with this email already has a Lumbung account');
    }

    // The raw token only travels in the email link; the database keeps its hash.
    const token = randomToken();
    const invite = await this.prisma.invite.create({
      data: {
        businessId: owner.businessId,
        email,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        invitedById: owner.id,
      },
      select: { id: true, email: true, expiresAt: true, createdAt: true, business: { select: { name: true } } },
    });

    void this.mail.sendStaffInvite(email, { businessName: invite.business.name, inviterName: owner.name, token });
    return { id: invite.id, email: invite.email, expiresAt: invite.expiresAt, createdAt: invite.createdAt };
  }

  async setActive(owner: AuthUser, userId: string, isActive: boolean) {
    if (userId === owner.id) throw new BadRequestException('You can’t deactivate your own account');

    // Looking the user up together with the businessId means another shop's user is simply
    // "not found" (404); we never confirm that an id from another business exists.
    const member = await this.prisma.user.findFirst({ where: { id: userId, businessId: owner.businessId } });
    if (!member) throw new NotFoundException('Team member not found');

    return this.prisma.$transaction(async (tx) => {
      if (!isActive) {
        // Log them out everywhere: their refresh tokens stop working right away.
        await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return tx.user.update({
        where: { id: userId },
        data: { isActive },
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      });
    });
  }
}
