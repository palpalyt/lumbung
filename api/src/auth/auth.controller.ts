// HTTP routes for auth. The controller only deals with the cookie; the service does the work.
// /auth/* has a stricter rate limit than the rest of the API to slow down password guessing.
import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CookieOptions, Request, Response } from 'express';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Public } from '../common/decorators/auth.decorators';
import { EnvironmentVariables } from '../config/env.validation';
import { AcceptInviteDto, LoginDto, RegisterDto } from './auth.dto';
import { AuthService, REFRESH_TOKEN_TTL_MS, Session } from './auth.service';

export const REFRESH_COOKIE = 'lumbung_refresh';

@ApiTags('auth')
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return this.startSession(res, await this.auth.register(dto));
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.startSession(res, await this.auth.login(dto));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.startSession(res, await this.auth.refresh(this.readCookie(req)));
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(this.readCookie(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Public()
  @Get('invites/:token')
  getInvite(@Param('token') token: string) {
    return this.auth.getInvite(token);
  }

  @Public()
  @Post('accept-invite')
  async acceptInvite(@Body() dto: AcceptInviteDto, @Res({ passthrough: true }) res: Response) {
    return this.startSession(res, await this.auth.acceptInvite(dto));
  }

  /** Puts the refresh token in the cookie and returns only the access token and user to JavaScript. */
  private startSession(res: Response, session: Session) {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...this.cookieOptions(), maxAge: REFRESH_TOKEN_TTL_MS });
    return { accessToken: session.accessToken, user: session.user };
  }

  private readCookie(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, string | undefined>;
    return cookies[REFRESH_COOKIE];
  }

  private cookieOptions(): CookieOptions {
    return {
      // httpOnly: JavaScript in the page can never read this cookie, so an XSS bug can't steal it.
      httpOnly: true,
      secure: this.config.get('COOKIE_SECURE', { infer: true }),
      sameSite: this.config.get('COOKIE_SAMESITE', { infer: true }),
      // Only sent to /api/auth/*, not with every product or sale request.
      path: '/api/auth',
    };
  }
}
