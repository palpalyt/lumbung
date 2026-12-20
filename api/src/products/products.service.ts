// Products: searchable list, detail, create and update, archive-or-delete, and images.
// Every query includes the user's businessId, so another shop's product is simply "not found".
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdjustmentReason, MovementType, Prisma } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { hideCosts } from '../common/hide-costs';
import { pageArgs, paginated } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { FileStorageService } from '../uploads/file-storage.service';
import { MAX_PRODUCT_IMAGES } from '../uploads/upload-rules';
import { CreateProductDto, ListProductsQueryDto, UpdateProductDto } from './products.dto';
import { generateSku } from './sku';
import { stockStatus } from './stock-status';

const listInclude = {
  category: { select: { id: true, name: true } },
  images: { select: { filename: true }, orderBy: { position: 'asc' }, take: 1 },
} satisfies Prisma.ProductInclude;

const detailInclude = {
  category: { select: { id: true, name: true } },
  images: { select: { id: true, filename: true, position: true }, orderBy: { position: 'asc' } },
} satisfies Prisma.ProductInclude;

const sortOrder: Record<ListProductsQueryDto['sort'], Prisma.ProductOrderByWithRelationInput> = {
  name: { name: 'asc' },
  stock: { stock: 'asc' },
  price: { sellPrice: 'asc' },
  newest: { createdAt: 'desc' },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorageService,
  ) {}

  async list(user: AuthUser, query: ListProductsQueryDto) {
    const where: Prisma.ProductWhereInput = {
      businessId: user.businessId,
      archivedAt: query.archived ? { not: null } : null,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q } }, { sku: { contains: query.q } }] } : {}),
      ...(query.stockStatus ? this.stockStatusFilter(query.stockStatus) : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: listInclude,
        orderBy: [sortOrder[query.sort], { name: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.product.count({ where }),
    ]);

    const data = rows.map(({ images, description, businessId, ...product }) =>
      hideCosts(user.role, { ...product, thumbnail: images[0]?.filename ?? null, stockStatus: stockStatus(product.stock, product.minStock) }, [
        'costPrice',
      ]),
    );
    return paginated(data, total, query);
  }

  async findOne(user: AuthUser, id: string) {
    const product = await this.prisma.product.findFirst({ where: { id, businessId: user.businessId }, include: detailInclude });
    if (!product) throw new NotFoundException('Product not found');
    const { businessId, ...rest } = product;
    return hideCosts(user.role, { ...rest, stockStatus: stockStatus(product.stock, product.minStock) }, ['costPrice']);
  }

  async create(user: AuthUser, dto: CreateProductDto) {
    const category = await this.findCategory(user, dto.categoryId);
    const sku = dto.sku ? dto.sku.toUpperCase() : await this.generateUniqueSku(user.businessId, category.name);

    // The product and its opening stock movement are saved together, so the stock ledger
    // starts at the same number the product shows.
    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          businessId: user.businessId,
          categoryId: category.id,
          name: dto.name,
          sku,
          unit: dto.unit,
          costPrice: dto.costPrice,
          sellPrice: dto.sellPrice,
          stock: dto.stock,
          minStock: dto.minStock,
          description: dto.description || null,
        },
      });
      if (dto.stock > 0) {
        await tx.stockMovement.create({
          data: {
            businessId: user.businessId,
            productId: created.id,
            type: MovementType.ADJUSTMENT,
            reason: AdjustmentReason.COUNT_CORRECTION,
            note: 'Opening stock',
            quantity: dto.stock,
            stockAfter: dto.stock,
            createdById: user.id,
          },
        });
      }
      return created;
    });
    return this.findOne(user, product.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateProductDto) {
    await this.findOwnProduct(user, id);
    if (dto.categoryId) await this.findCategory(user, dto.categoryId);

    await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        sku: dto.sku ? dto.sku.toUpperCase() : undefined,
        categoryId: dto.categoryId,
        unit: dto.unit,
        costPrice: dto.costPrice,
        sellPrice: dto.sellPrice,
        minStock: dto.minStock,
        description: dto.description === undefined ? undefined : dto.description || null,
        archivedAt: dto.archived === undefined ? undefined : dto.archived ? new Date() : null,
      },
    });
    return this.findOne(user, id);
  }

  /**
   * A product that appears in a sale or purchase order is archived (hidden, history kept);
   * deleting it would break those old receipts. An unused product is really deleted.
   */
  async remove(user: AuthUser, id: string) {
    await this.findOwnProduct(user, id);
    const [sales, purchases] = await Promise.all([
      this.prisma.saleItem.count({ where: { productId: id } }),
      this.prisma.purchaseOrderItem.count({ where: { productId: id } }),
    ]);
    if (sales + purchases > 0) {
      await this.prisma.product.update({ where: { id }, data: { archivedAt: new Date() } });
      return { archived: true };
    }

    const images = await this.prisma.productImage.findMany({ where: { productId: id }, select: { filename: true } });
    await this.prisma.$transaction([
      this.prisma.stockMovement.deleteMany({ where: { productId: id } }),
      this.prisma.product.delete({ where: { id } }),
    ]);
    await this.storage.remove('products', images.map((i) => i.filename));
    return { archived: false };
  }

  async addImages(user: AuthUser, id: string, files: Express.Multer.File[] | undefined) {
    if (!files || files.length === 0) throw new BadRequestException('Choose at least one image');
    await this.findOwnProduct(user, id);

    const existing = await this.prisma.productImage.findMany({ where: { productId: id }, select: { position: true } });
    if (existing.length + files.length > MAX_PRODUCT_IMAGES) {
      throw new BadRequestException(`A product can have at most ${MAX_PRODUCT_IMAGES} images (this one has ${existing.length})`);
    }

    const nextPosition = Math.max(-1, ...existing.map((i) => i.position)) + 1;
    const stored = await this.storage.save('products', files);
    try {
      await this.prisma.productImage.createMany({
        data: stored.map((file, index) => ({
          productId: id,
          filename: file.filename,
          mimeType: file.mimeType,
          size: file.size,
          position: nextPosition + index,
        })),
      });
    } catch (error) {
      // The files are on disk but the database said no: remove them so nothing is orphaned.
      await this.storage.remove('products', stored.map((f) => f.filename));
      throw error;
    }
    return this.findOne(user, id);
  }

  async removeImage(user: AuthUser, id: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId: id, product: { businessId: user.businessId } },
    });
    if (!image) throw new NotFoundException('Image not found');
    await this.prisma.productImage.delete({ where: { id: imageId } });
    await this.storage.remove('products', [image.filename]);
    return this.findOne(user, id);
  }

  private stockStatusFilter(status: 'in' | 'low' | 'out'): Prisma.ProductWhereInput {
    // A field reference compares two columns of the same row: stock <= minStock.
    const minStock = this.prisma.product.fields.minStock;
    if (status === 'out') return { stock: { lte: 0 } };
    if (status === 'low') return { stock: { gt: 0, lte: minStock } };
    return { stock: { gt: minStock } };
  }

  private async findOwnProduct(user: AuthUser, id: string) {
    const product = await this.prisma.product.findFirst({ where: { id, businessId: user.businessId }, select: { id: true } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private async findCategory(user: AuthUser, categoryId: string) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, businessId: user.businessId } });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  private async generateUniqueSku(businessId: string, categoryName: string): Promise<string> {
    // 36^5 = 60 million combinations, so a clash is very unlikely; we still check a few times.
    for (let attempt = 0; attempt < 5; attempt++) {
      const sku = generateSku(categoryName);
      const taken = await this.prisma.product.findUnique({ where: { businessId_sku: { businessId, sku } }, select: { id: true } });
      if (!taken) return sku;
    }
    throw new ConflictException('Could not generate a unique SKU. Please type one.');
  }
}
