// Suppliers the shop buys from. A supplier that already has purchase orders is archived
// instead of deleted, so those orders keep showing who they were from.
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { pageArgs, paginated } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto, ListSuppliersQueryDto, UpdateSupplierDto } from './suppliers.dto';

/** "" from a form means "no value", which we store as null. */
const blankToNull = (value: string | undefined) => (value === '' ? null : value);

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser, query: ListSuppliersQueryDto) {
    const where: Prisma.SupplierWhereInput = {
      businessId: user.businessId,
      archivedAt: query.archived ? { not: null } : null,
      ...(query.q
        ? { OR: [{ name: { contains: query.q } }, { contactName: { contains: query.q } }, { email: { contains: query.q } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        orderBy: { name: 'asc' },
        include: { _count: { select: { purchaseOrders: true } } },
        ...pageArgs(query),
      }),
      this.prisma.supplier.count({ where }),
    ]);
    const data = rows.map(({ _count, businessId, ...supplier }) => ({ ...supplier, purchaseOrderCount: _count.purchaseOrders }));
    return paginated(data, total, query);
  }

  findOne(user: AuthUser, id: string) {
    return this.findOwn(user, id);
  }

  create(user: AuthUser, dto: CreateSupplierDto) {
    return this.prisma.supplier.create({
      data: {
        businessId: user.businessId,
        name: dto.name,
        contactName: blankToNull(dto.contactName),
        email: blankToNull(dto.email?.toLowerCase()),
        phone: blankToNull(dto.phone),
        address: blankToNull(dto.address),
      },
    });
  }

  async update(user: AuthUser, id: string, dto: UpdateSupplierDto) {
    await this.findOwn(user, id);
    return this.prisma.supplier.update({
      where: { id },
      data: {
        name: dto.name,
        contactName: blankToNull(dto.contactName),
        email: blankToNull(dto.email?.toLowerCase()),
        phone: blankToNull(dto.phone),
        address: blankToNull(dto.address),
        archivedAt: dto.archived === undefined ? undefined : dto.archived ? new Date() : null,
      },
    });
  }

  /** Deletes an unused supplier; archives one that has purchase orders. */
  async remove(user: AuthUser, id: string): Promise<{ archived: boolean }> {
    await this.findOwn(user, id);
    if (await this.prisma.purchaseOrder.count({ where: { supplierId: id } })) {
      await this.prisma.supplier.update({ where: { id }, data: { archivedAt: new Date() } });
      return { archived: true };
    }
    await this.prisma.supplier.delete({ where: { id } });
    return { archived: false };
  }

  // Scoped by businessId: another shop's supplier is "not found", never "forbidden".
  private async findOwn(user: AuthUser, id: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: { id, businessId: user.businessId } });
    if (!supplier) throw new NotFoundException('Supplier not found');
    return supplier;
  }
}
