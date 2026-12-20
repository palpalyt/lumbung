// Category routes: everyone can list (the product filters need them), only the owner changes them.
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { CategoryDto, ListCategoriesQueryDto } from './categories.dto';
import { CategoriesService } from './categories.service';

@ApiTags('categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListCategoriesQueryDto) {
    return this.categories.list(user, query);
  }

  @Roles(Role.OWNER)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CategoryDto) {
    return this.categories.create(user, dto.name);
  }

  @Roles(Role.OWNER)
  @Patch(':id')
  rename(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CategoryDto) {
    return this.categories.rename(user, id, dto.name);
  }

  @Roles(Role.OWNER)
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.categories.remove(user, id);
  }
}
