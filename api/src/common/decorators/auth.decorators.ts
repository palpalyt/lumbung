// Small decorators that controllers use to describe access rules:
// @Public() skips the login check, @Roles(Role.OWNER) limits a route, @CurrentUser() reads the user.
import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser } from '../auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  // The JWT guard runs first and always sets request.user on non-public routes.
  return ctx.switchToHttp().getRequest<Request>().user!;
});
