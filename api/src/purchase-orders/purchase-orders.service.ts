// Purchase orders: buying stock from a supplier. A PO is written as a DRAFT, sent to the
// supplier (ORDERED, which emails them), and finally RECEIVED when the goods arrive, which
// puts the items on the shelf. Invoices and delivery notes are attached as files.
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma, PurchaseOrderStatus, Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { hideCosts } from '../common/hide-costs';
import { formatDocumentNumber, jakartaDateKey, jakartaDayRange, nextSequence } from '../common/jakarta-time';
import { assertTotalWithinLimit } from '../common/money';
import { pageArgs, paginated } from '../common/pagination';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { FileStorageService } from '../uploads/file-storage.service';
import { assertTransition } from './po-status';
import { CreatePurchaseOrderDto, ListPurchaseOrdersQueryDto } from './purchase-orders.dto';

const { DRAFT, ORDERED, RECEIVED, CANCELLED } = PurchaseOrderStatus;

const userName = { select: { id: true, name: true } } as const;

const detailInclude = {
  supplier: { select: { id: true, name: true, email: true, phone: true, contactName: true } },
  items: { orderBy: { id: 'asc' }, include: { product: { select: { id: true, name: true, sku: true, unit: true, stock: true } } } },
  attachments: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: userName } },
  createdBy: userName,
  receivedBy: userName,
} satisfies Prisma.PurchaseOrderInclude;

type PurchaseOrderWithDetails = Prisma.PurchaseOrderGetPayload<{ include: typeof detailInclude }>;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly storage: FileStorageService,
  ) {}

  async list(user: AuthUser, query: ListPurchaseOrdersQueryDto) {
    const where: Prisma.PurchaseOrderWhereInput = {
      businessId: user.businessId,
      status: query.status,
      supplierId: query.supplierId,
      createdAt: jakartaDayRange(query.from, query.to),
    };
    const [rows, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        include: { supplier: { select: { id: true, name: true } }, _count: { select: { items: true, attachments: true } } },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    const data = rows.map(({ _count, businessId, ...po }) =>
      hideCosts(user.role, { ...po, itemCount: _count.items, attachmentCount: _count.attachments }, ['totalCost']),
    );
    return paginated(data, total, query);
  }

  async findOne(user: AuthUser, id: string) {
    const po = await this.prisma.purchaseOrder.findFirst({ where: { id, businessId: user.businessId }, include: detailInclude });
    if (!po) throw new NotFoundException('Purchase order not found');
    return this.present(user, po);
  }

  async create(user: AuthUser, dto: CreatePurchaseOrderDto) {
    const po = await this.prisma.$transaction(async (tx) => {
      const { items, totalCost } = await this.checkLines(tx, user, dto);
      const now = new Date();
      const latest = await tx.purchaseOrder.findFirst({
        where: { businessId: user.businessId, number: { startsWith: `PO-${jakartaDateKey(now)}-` } },
        orderBy: { number: 'desc' },
        select: { number: true },
      });
      return tx.purchaseOrder.create({
        data: {
          businessId: user.businessId,
          supplierId: dto.supplierId,
          number: formatDocumentNumber('PO', now, nextSequence(latest?.number)),
          expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : null,
          note: dto.note || null,
          totalCost,
          createdById: user.id,
          items: { create: items },
        },
      });
    });
    return this.findOne(user, po.id);
  }

  /** Only a draft can be edited: once the supplier has the order, it is a promise to them. */
  async replaceDraft(user: AuthUser, id: string, dto: CreatePurchaseOrderDto) {
    await this.prisma.$transaction(async (tx) => {
      const po = await this.findOwn(tx, user, id);
      if (po.status !== DRAFT) throw new BadRequestException('Only a draft purchase order can be edited');
      const { items, totalCost } = await this.checkLines(tx, user, dto);
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId: dto.supplierId,
          expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : null,
          note: dto.note || null,
          totalCost,
          items: { create: items },
        },
      });
    });
    return this.findOne(user, id);
  }

  async changeStatus(user: AuthUser, id: string, status: PurchaseOrderStatus) {
    // Staff may only confirm that goods arrived; ordering and cancelling are owner decisions.
    if (status !== RECEIVED && user.role !== Role.OWNER) {
      throw new ForbiddenException('Only the shop owner can do this');
    }

    await this.prisma.$transaction(async (tx) => {
      const po = await this.findOwn(tx, user, id);
      assertTransition(po.status, status);

      // Conditional on the status we just read, so two people pressing "Receive" at the same
      // time can't both add the stock: the second update matches nothing.
      const { count } = await tx.purchaseOrder.updateMany({
        where: { id, status: po.status },
        data: {
          status,
          orderedAt: status === ORDERED ? new Date() : undefined,
          receivedAt: status === RECEIVED ? new Date() : undefined,
          receivedById: status === RECEIVED ? user.id : undefined,
          cancelledAt: status === CANCELLED ? new Date() : undefined,
        },
      });
      if (count === 0) throw new BadRequestException('This purchase order was just changed by someone else. Reload and try again.');

      if (status === RECEIVED) await this.receiveItems(tx, user, id);
    });

    // After the commit, so the supplier is never emailed about an order that was rolled back.
    if (status === ORDERED) await this.emailSupplier(id);
    return this.findOne(user, id);
  }

  async addAttachment(user: AuthUser, id: string, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Choose a file to upload');
    await this.findOwn(this.prisma, user, id);

    const [stored] = await this.storage.save('documents', [file]);
    try {
      return await this.prisma.attachment.create({
        data: { purchaseOrderId: id, ...stored, uploadedById: user.id },
        include: { uploadedBy: userName },
      });
    } catch (error) {
      // The row could not be saved, so the file on disk would be an orphan: remove it.
      await this.storage.remove('documents', [stored.filename]);
      throw error;
    }
  }

  /** Looks the attachment up through its purchase order, so another shop's file is a 404. */
  async openAttachment(user: AuthUser, id: string, attachmentId: string) {
    const attachment = await this.findOwnAttachment(user, id, attachmentId);
    return { attachment, stream: this.storage.open('documents', attachment.filename) };
  }

  async removeAttachment(user: AuthUser, id: string, attachmentId: string) {
    const attachment = await this.findOwnAttachment(user, id, attachmentId);
    await this.prisma.attachment.delete({ where: { id: attachment.id } });
    await this.storage.remove('documents', [attachment.filename]);
  }

  /** Inside the RECEIVED transaction: every item goes on the shelf and into the ledger. */
  private async receiveItems(tx: Prisma.TransactionClient, user: AuthUser, id: string) {
    const items = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: id } });
    for (const item of items) {
      // The product's cost price becomes the latest price we paid. It is the simplest rule a
      // shop owner understands ("what does a new one cost me?"), and it keeps the margin shown
      // on the product page honest. Old sales are not affected: each sale item kept its own
      // unitCost snapshot when it was sold.
      const product = await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity }, costPrice: item.unitCost },
        select: { stock: true },
      });
      await tx.stockMovement.create({
        data: {
          businessId: user.businessId,
          productId: item.productId,
          type: MovementType.PURCHASE,
          quantity: item.quantity,
          stockAfter: product.stock,
          purchaseOrderId: id,
          createdById: user.id,
        },
      });
    }
  }

  /** Checks the supplier and products belong to this shop, and computes the total on the server. */
  private async checkLines(tx: Prisma.TransactionClient, user: AuthUser, dto: CreatePurchaseOrderDto) {
    const supplier = await tx.supplier.findFirst({ where: { id: dto.supplierId, businessId: user.businessId, archivedAt: null } });
    if (!supplier) throw new BadRequestException('Choose one of your active suppliers');

    const productIds = dto.items.map((line) => line.productId);
    const found = await tx.product.count({ where: { id: { in: productIds }, businessId: user.businessId, archivedAt: null } });
    if (found !== productIds.length) throw new BadRequestException('One of the products is not available any more');

    const totalCost = dto.items.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
    assertTotalWithinLimit(totalCost);
    return { items: dto.items.map(({ productId, quantity, unitCost }) => ({ productId, quantity, unitCost })), totalCost };
  }

  private async emailSupplier(id: string) {
    const po = await this.prisma.purchaseOrder.findUniqueOrThrow({
      where: { id },
      include: { business: true, supplier: true, items: { include: { product: { select: { name: true, unit: true } } } } },
    });
    if (!po.supplier.email) return;
    // Not awaited: the owner's click shouldn't wait for the SMTP server, and send() never throws.
    void this.mail.sendPurchaseOrder(po.supplier.email, {
      businessName: po.business.name,
      businessAddress: po.business.address,
      businessPhone: po.business.phone,
      supplierName: po.supplier.name,
      number: po.number,
      expectedDate: po.expectedDate,
      note: po.note,
      items: po.items.map((item) => ({ name: item.product.name, unit: item.product.unit, quantity: item.quantity, unitCost: item.unitCost })),
      totalCost: po.totalCost,
    });
  }

  private async findOwn(db: Prisma.TransactionClient, user: AuthUser, id: string) {
    const po = await db.purchaseOrder.findFirst({ where: { id, businessId: user.businessId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    return po;
  }

  private async findOwnAttachment(user: AuthUser, id: string, attachmentId: string) {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, purchaseOrderId: id, purchaseOrder: { businessId: user.businessId } },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    return attachment;
  }

  private present(user: AuthUser, po: PurchaseOrderWithDetails) {
    const { businessId, items, ...rest } = po;
    return hideCosts(user.role, { ...rest, items: items.map((item) => hideCosts(user.role, item, ['unitCost'])) }, ['totalCost']);
  }
}
