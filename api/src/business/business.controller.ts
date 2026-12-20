// The shop's own settings (name, address, phone). Everyone can read them; only the owner edits.
// Small enough that the controller talks to Prisma directly instead of adding a service.
import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

export class UpdateBusinessDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

const businessSelect = { id: true, name: true, address: true, phone: true, createdAt: true } as const;

@ApiTags('business')
@ApiBearerAuth()
@Controller('business')
export class BusinessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId }, select: businessSelect });
  }

  @Roles(Role.OWNER)
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateBusinessDto) {
    // Empty strings clear the optional fields.
    return this.prisma.business.update({
      where: { id: user.businessId },
      data: { name: dto.name, address: dto.address === '' ? null : dto.address, phone: dto.phone === '' ? null : dto.phone },
      select: businessSelect,
    });
  }
}
