// Two dashboards: the owner's money view and the staff's simple "my day" view.
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Roles(Role.OWNER)
  @Get()
  owner(@CurrentUser() user: AuthUser) {
    return this.dashboard.owner(user);
  }

  @Get('staff')
  staff(@CurrentUser() user: AuthUser) {
    return this.dashboard.staff(user);
  }
}
