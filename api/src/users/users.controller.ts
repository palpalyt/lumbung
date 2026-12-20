// Team routes. Everything here is owner-only.
import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/pagination';
import { InviteStaffDto, SetActiveDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('team')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.users.list(user, query);
  }

  @Get('invites')
  listInvites(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.users.listPendingInvites(user, query);
  }

  @Post('invite')
  invite(@CurrentUser() user: AuthUser, @Body() dto: InviteStaffDto) {
    return this.users.invite(user, dto.email);
  }

  @Patch(':id/active')
  setActive(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SetActiveDto) {
    return this.users.setActive(user, id, dto.isActive);
  }
}
