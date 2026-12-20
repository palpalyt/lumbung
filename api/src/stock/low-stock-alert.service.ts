// Emails the owner when a sale or adjustment drops products to or below their minimum stock.
// It runs after the stock transaction has committed, and sends at most one alert per product
// per day: lowStockAlertedAt remembers when we last warned about each product.
import { Injectable, Logger } from '@nestjs/common';
import { Role } from '@prisma/client';
import { startOfJakartaDay } from '../common/jakarta-time';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LowStockAlertService {
  private readonly logger = new Logger(LowStockAlertService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Never throws: a failed check or email must not turn a successful sale into an error. */
  async checkAndAlert(businessId: string, productIds: string[]): Promise<void> {
    try {
      await this.alertLowProducts(businessId, productIds);
    } catch (error) {
      this.logger.error(`Low-stock check failed: ${(error as Error).message}`);
    }
  }

  private async alertLowProducts(businessId: string, productIds: string[]): Promise<void> {
    const startOfToday = startOfJakartaDay(new Date());
    const notAlertedToday = { OR: [{ lowStockAlertedAt: null }, { lowStockAlertedAt: { lt: startOfToday } }] };

    const lowProducts = await this.prisma.product.findMany({
      where: {
        businessId,
        id: { in: productIds },
        archivedAt: null,
        stock: { lte: this.prisma.product.fields.minStock },
        ...notAlertedToday,
      },
      select: { id: true, name: true, sku: true, stock: true, minStock: true, unit: true },
    });
    if (lowProducts.length === 0) return;

    // Mark them first (with the same "not alerted today" condition), so two sales finishing
    // at the same moment can't both send an alert for the same product.
    await this.prisma.product.updateMany({
      where: { id: { in: lowProducts.map((p) => p.id) }, ...notAlertedToday },
      data: { lowStockAlertedAt: new Date() },
    });

    const [business, owners] = await Promise.all([
      this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { name: true } }),
      this.prisma.user.findMany({ where: { businessId, role: Role.OWNER, isActive: true }, select: { email: true } }),
    ]);
    if (owners.length === 0) return;

    // Not awaited: the sale's response shouldn't wait for the SMTP server.
    void this.mail.sendLowStockAlert(
      owners.map((o) => o.email),
      { businessName: business.name, items: lowProducts },
    );
  }
}
