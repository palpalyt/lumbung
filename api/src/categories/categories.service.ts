// Product categories. A category can only be deleted when no product (not even an archived
// one) still uses it; otherwise those products would lose their category.
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paginated } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { ListCategoriesQueryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser, query: ListCategoriesQueryDto) {
    const where = { businessId: user.businessId, ...(query.q ? { name: { contains: query.q } } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        orderBy: { name: 'asc' },
        include: { _count: { select: { products: { where: { archivedAt: null } } } } },
        ...pageArgs(query),
      }),
      this.prisma.category.count({ where }),
    ]);
    const data = rows.map(({ _count, ...category }) => ({ ...category, productCount: _count.products }));
    return paginated(data, total, query);
  }

  create(user: AuthUser, name: string) {
    return this.prisma.category.create({ data: { businessId: user.businessId, name } });
  }

  async rename(user: AuthUser, id: string, name: string) {
    await this.findOwn(user, id);
    return this.prisma.category.update({ where: { id }, data: { name } });
  }

  async remove(user: AuthUser, id: string) {
    await this.findOwn(user, id);
    if (await this.prisma.product.count({ where: { categoryId: id } })) {
      throw new ConflictException('This category still has products. Move them to another category first.');
    }
    await this.prisma.category.delete({ where: { id } });
  }

  private async findOwn(user: AuthUser, id: string) {
    const category = await this.prisma.category.findFirst({ where: { id, businessId: user.businessId } });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }
}
