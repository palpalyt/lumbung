// Demo data for Lumbung: "Toko Sumber Rejeki" with 60 days of history, plus a second shop to
// show tenant isolation. Events (purchase receipts and sales) are replayed in time order so every
// stock movement's running balance (stockAfter) is consistent with the final product stock.
import 'dotenv/config';
import {
  AdjustmentReason,
  MovementType,
  PaymentMethod,
  Prisma,
  PrismaClient,
  PurchaseOrderStatus,
  Role,
  SaleStatus,
  Unit,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DAY_MS, formatDocumentNumber, jakartaDateKey, startOfJakartaDay } from '../src/common/jakarta-time';
import { generateSku } from '../src/products/sku';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Lumbung123';
const uploadDir = resolve(process.env.UPLOAD_DIR ?? './uploads');
const seedImageDir = join(__dirname, 'seed-images');

// A small seeded random generator, so every reset produces the same demo story.
let randomState = 20261221;
function random() {
  randomState = (randomState + 0x6d2b79f5) | 0;
  let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randomInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];

type ProductSeed = [name: string, unit: Unit, cost: number, sell: number, image?: string];

const catalog: Record<string, ProductSeed[]> = {
  Sembako: [
    ['Beras Pandan Wangi 5kg', Unit.pack, 68000, 75000, 'sembako-beras'],
    ['Beras Rojolele 5kg', Unit.pack, 72000, 80000],
    ['Minyak Goreng 2L', Unit.pcs, 34000, 38000, 'sembako-minyak'],
    ['Gula Pasir 1kg', Unit.kg, 15500, 17500, 'sembako-gula'],
    ['Tepung Terigu Protein Sedang 1kg', Unit.pcs, 11000, 13000],
    ['Telur Ayam Negeri', Unit.kg, 26000, 29000],
    ['Mie Instan Goreng (dus isi 40)', Unit.box, 105000, 115000],
    ['Mie Instan Kuah Ayam Bawang', Unit.pcs, 2800, 3500],
  ],
  Minuman: [
    ['Air Mineral 600ml', Unit.pcs, 2500, 4000, 'minuman-air'],
    ['Air Mineral Galon 19L', Unit.pcs, 17000, 21000],
    ['Teh Melati Botol 450ml', Unit.pcs, 4000, 5500, 'minuman-teh'],
    ['Kopi Bubuk Robusta 200g', Unit.pack, 14000, 17000, 'minuman-kopi'],
    ['Kopi Susu Sachet (renceng 10)', Unit.pack, 13000, 15500],
    ['Susu UHT Cokelat 250ml', Unit.pcs, 5200, 6500],
    ['Sirup Rasa Jeruk 460ml', Unit.pcs, 16000, 19500],
    ['Teh Celup Melati (isi 25)', Unit.box, 6500, 8000],
  ],
  'Makanan Ringan': [
    ['Keripik Singkong Balado 200g', Unit.pack, 9000, 12000, 'snack-keripik'],
    ['Kacang Garing 250g', Unit.pack, 11000, 14000],
    ['Biskuit Kelapa 300g', Unit.pack, 8500, 11000, 'snack-biskuit'],
    ['Wafer Cokelat', Unit.pcs, 1500, 2000],
    ['Kerupuk Udang 250g', Unit.pack, 15000, 19000],
    ['Roti Tawar Kupas', Unit.pcs, 13000, 16000],
    ['Permen Jahe (isi 50)', Unit.pack, 7000, 9500],
  ],
  'Bumbu Dapur': [
    ['Kecap Manis 520ml', Unit.pcs, 19000, 23000, 'bumbu-kecap'],
    ['Saus Sambal 340ml', Unit.pcs, 9500, 12000, 'bumbu-sambal'],
    ['Garam Beryodium 250g', Unit.pcs, 2500, 3500],
    ['Bawang Merah', Unit.kg, 32000, 40000],
    ['Bawang Putih', Unit.kg, 30000, 38000],
    ['Cabai Rawit', Unit.kg, 45000, 60000],
    ['Penyedap Rasa 100g', Unit.pack, 4500, 6000],
    ['Merica Bubuk 50g', Unit.pcs, 6000, 8000],
  ],
  Kebersihan: [
    ['Sabun Cuci Piring 780ml', Unit.pcs, 13000, 16000, 'kebersihan-sabun'],
    ['Deterjen Bubuk 800g', Unit.pack, 18000, 22000, 'kebersihan-deterjen'],
    ['Pewangi Pakaian 900ml', Unit.pcs, 14000, 17500],
    ['Pembersih Lantai 800ml', Unit.pcs, 12000, 15000],
    ['Tisu Gulung (isi 10)', Unit.pack, 22000, 27000],
    ['Sapu Ijuk', Unit.pcs, 20000, 28000],
  ],
  'Perawatan Diri': [
    ['Sabun Mandi Batang 85g', Unit.pcs, 3200, 4500],
    ['Sampo Sachet (renceng 12)', Unit.pack, 9000, 12000, 'perawatan-sampo'],
    ['Pasta Gigi 190g', Unit.pcs, 11000, 14000, 'perawatan-pasta'],
    ['Sikat Gigi', Unit.pcs, 5000, 7500],
    ['Minyak Kayu Putih 60ml', Unit.pcs, 18000, 23000],
    ['Popok Bayi M (isi 20)', Unit.pack, 45000, 54000],
  ],
};

// Supplier -> the categories it sells, so purchase orders look believable.
const supplierSeeds = [
  { name: 'CV Beras Makmur', contactName: 'Pak Hendra', email: 'order@berasmakmur.id', phone: '0812-3301-4410', address: 'Jl. Raya Kediri 12, Kediri', categories: ['Sembako'] },
  { name: 'PT Sumber Pangan Nusantara', contactName: 'Ibu Lestari', email: 'sales@sumberpangan.id', phone: '021-555-0192', address: 'Kawasan Industri Pulogadung, Jakarta', categories: ['Sembako', 'Bumbu Dapur'] },
  { name: 'UD Sinar Jaya Minuman', contactName: 'Koh Andi', email: 'sinarjaya.minuman@mail.id', phone: '0813-2290-1187', address: 'Jl. Pahlawan 45, Surabaya', categories: ['Minuman'] },
  { name: 'Toko Grosir Abadi', contactName: 'Bu Wati', email: 'grosirabadi@mail.id', phone: '0857-1123-9002', address: 'Pasar Besar Blok C 8, Malang', categories: ['Makanan Ringan', 'Bumbu Dapur'] },
  { name: 'CV Bersih Sentosa', contactName: 'Mas Dimas', email: 'cs@bersihsentosa.id', phone: '0821-4410-7731', address: 'Jl. Gatot Subroto 77, Sidoarjo', categories: ['Kebersihan', 'Perawatan Diri'] },
];

const customerNames = ['Bu Siti', 'Pak Joko', 'Mbak Ayu', 'Pak RT Darmo', 'Bu Endang', 'Warung Mak Ijah', 'Mas Fajar', 'Bu Ratna'];

function copySeedFile(source: string, folder: 'products' | 'documents', extension: string) {
  const filename = `${randomUUID()}.${extension}`;
  copyFileSync(join(seedImageDir, source), join(uploadDir, folder, filename));
  return filename;
}

async function clearDatabase() {
  // Children first, so foreign keys never block a delete.
  await prisma.stockMovement.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.invite.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.business.deleteMany();
}

async function main() {
  await clearDatabase();
  rmSync(uploadDir, { recursive: true, force: true });
  mkdirSync(join(uploadDir, 'products'), { recursive: true });
  mkdirSync(join(uploadDir, 'documents'), { recursive: true });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const now = new Date();
  const historyStart = new Date(startOfJakartaDay(now).getTime() - 60 * DAY_MS);

  const shop = await prisma.business.create({
    data: { name: 'Toko Sumber Rejeki', address: 'Jl. Kenanga No. 17, Malang', phone: '0341-552-781' },
  });
  const owner = await prisma.user.create({
    data: { businessId: shop.id, name: 'Sri Wahyuni', email: 'owner@sumberrejeki.id', passwordHash, role: Role.OWNER, createdAt: historyStart },
  });
  const rina = await prisma.user.create({
    data: { businessId: shop.id, name: 'Rina Kartika', email: 'rina@sumberrejeki.id', passwordHash, role: Role.STAFF, createdAt: historyStart },
  });
  const budi = await prisma.user.create({
    data: { businessId: shop.id, name: 'Budi Santoso', email: 'budi@sumberrejeki.id', passwordHash, role: Role.STAFF, createdAt: historyStart },
  });
  const cashiers = [owner, rina, rina, budi, budi];

  type SimProduct = { id: string; name: string; categoryName: string; costPrice: number; sellPrice: number; stock: number; unit: Unit };
  const products: SimProduct[] = [];
  const movements: Prisma.StockMovementCreateManyInput[] = [];
  const openingTime = new Date(historyStart.getTime() - DAY_MS);

  for (const [categoryName, items] of Object.entries(catalog)) {
    const category = await prisma.category.create({ data: { businessId: shop.id, name: categoryName, createdAt: openingTime } });
    for (const [name, unit, costPrice, sellPrice, image] of items) {
      const openingStock = unit === Unit.box ? randomInt(8, 15) : randomInt(40, 90);
      const product = await prisma.product.create({
        data: {
          businessId: shop.id,
          categoryId: category.id,
          name,
          sku: generateSku(categoryName),
          unit,
          costPrice,
          sellPrice,
          stock: openingStock,
          minStock: unit === Unit.box ? 3 : 10,
          description: `${name}. Stocked by Toko Sumber Rejeki.`,
          createdAt: openingTime,
          images: image
            ? { create: { filename: copySeedFile(`${image}.png`, 'products', 'png'), mimeType: 'image/png', size: 2300, position: 0 } }
            : undefined,
        },
      });
      products.push({ id: product.id, name, categoryName, costPrice, sellPrice, stock: openingStock, unit });
      movements.push({
        businessId: shop.id, productId: product.id, type: MovementType.ADJUSTMENT, quantity: openingStock,
        stockAfter: openingStock, reason: AdjustmentReason.COUNT_CORRECTION, note: 'Opening stock count',
        createdById: owner.id, createdAt: openingTime,
      });
    }
  }

  const suppliers = [];
  for (const seed of supplierSeeds) {
    const { categories, ...data } = seed;
    const supplier = await prisma.supplier.create({ data: { ...data, businessId: shop.id, createdAt: openingTime } });
    suppliers.push({ ...supplier, categories });
  }

  // Build the timeline: purchase orders first (their receipts become events), then sales.
  type Event = { at: Date; run: () => Promise<void> };
  const events: Event[] = [];
  const counters = new Map<string, number>();
  const numberFor = (prefix: 'INV' | 'PO', at: Date) => {
    const key = `${prefix}-${jakartaDateKey(at)}`;
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);
    return formatDocumentNumber(prefix, at, next);
  };

  const poPlan: PurchaseOrderStatus[] = [
    ...Array<PurchaseOrderStatus>(9).fill(PurchaseOrderStatus.RECEIVED),
    PurchaseOrderStatus.CANCELLED,
    ...Array<PurchaseOrderStatus>(3).fill(PurchaseOrderStatus.ORDERED),
    ...Array<PurchaseOrderStatus>(2).fill(PurchaseOrderStatus.DRAFT),
  ];
  for (const [index, status] of poPlan.entries()) {
    // Received orders are spread over the past; open orders are recent.
    const daysAgo = status === PurchaseOrderStatus.RECEIVED ? 56 - index * 6 : randomInt(0, 4);
    const createdAt = new Date(startOfJakartaDay(now).getTime() - daysAgo * DAY_MS + randomInt(8, 11) * 3_600_000);
    const supplier = suppliers[index % suppliers.length];
    const candidates = products.filter((p) => supplier.categories.includes(p.categoryName));
    const chosen = [...new Set(Array.from({ length: randomInt(2, 4) }, () => pick(candidates)))];
    const items = chosen.map((p) => ({ product: p, quantity: p.unit === Unit.box ? randomInt(5, 10) : randomInt(20, 48) }));
    const totalCost = items.reduce((sum, i) => sum + i.quantity * i.product.costPrice, 0);
    const receivedAt = new Date(createdAt.getTime() + randomInt(2, 4) * DAY_MS);

    const po = await prisma.purchaseOrder.create({
      data: {
        businessId: shop.id,
        supplierId: supplier.id,
        number: numberFor('PO', createdAt),
        status,
        expectedDate: new Date(createdAt.getTime() + 3 * DAY_MS),
        note: index % 4 === 0 ? 'Please deliver before 10:00, the shop opens at 07:00.' : null,
        totalCost,
        createdById: owner.id,
        createdAt,
        orderedAt: status === PurchaseOrderStatus.DRAFT ? null : new Date(createdAt.getTime() + 3_600_000),
        cancelledAt: status === PurchaseOrderStatus.CANCELLED ? new Date(createdAt.getTime() + DAY_MS) : null,
        items: { create: items.map((i) => ({ productId: i.product.id, quantity: i.quantity, unitCost: i.product.costPrice })) },
        attachments:
          status === PurchaseOrderStatus.RECEIVED && index < 3
            ? {
                create: {
                  filename: copySeedFile('sample-invoice.pdf', 'documents', 'pdf'),
                  originalName: 'faktur-supplier.pdf',
                  mimeType: 'application/pdf',
                  size: 954,
                  uploadedById: owner.id,
                  createdAt: receivedAt,
                },
              }
            : undefined,
      },
    });

    if (status === PurchaseOrderStatus.RECEIVED) {
      events.push({
        at: receivedAt,
        run: async () => {
          for (const item of items) {
            item.product.stock += item.quantity;
            movements.push({
              businessId: shop.id, productId: item.product.id, type: MovementType.PURCHASE, quantity: item.quantity,
              stockAfter: item.product.stock, purchaseOrderId: po.id, createdById: rina.id, createdAt: receivedAt,
            });
          }
          await prisma.purchaseOrder.update({ where: { id: po.id }, data: { receivedAt, receivedById: rina.id } });
        },
      });
    }
  }

  // Roughly 250 sales over 60 days, a little busier on recent days and weekends.
  for (let day = 60; day >= 0; day--) {
    const dayStart = new Date(startOfJakartaDay(now).getTime() - day * DAY_MS);
    const weekend = [0, 6].includes(new Date(dayStart.getTime() + 7 * 3_600_000).getUTCDay());
    const count = randomInt(2, 5) + (weekend ? 1 : 0) + (day < 14 ? 1 : 0);
    for (let n = 0; n < count; n++) {
      // Shop hours are 07:00-21:00 WIB; today's sales stay in the past.
      const at = new Date(dayStart.getTime() + randomInt(7 * 60, 21 * 60 - 1) * 60_000);
      if (at > now) continue;
      events.push({
        at,
        run: async () => {
          const lines = new Map<SimProduct, number>();
          for (let k = randomInt(1, 4); k > 0; k--) {
            const product = pick(products);
            const quantity = Math.min(randomInt(1, product.unit === Unit.box ? 1 : 3), product.stock - (lines.get(product) ?? 0));
            if (quantity > 0) lines.set(product, (lines.get(product) ?? 0) + quantity);
          }
          if (lines.size === 0) return;

          const cashier = pick(cashiers);
          const voided = random() < 0.025;
          const items = [...lines].map(([product, quantity]) => ({
            productId: product.id, productName: product.name, unitPrice: product.sellPrice, unitCost: product.costPrice,
            quantity, subtotal: quantity * product.sellPrice,
          }));
          const sale = await prisma.sale.create({
            data: {
              businessId: shop.id,
              number: numberFor('INV', at),
              paymentMethod: pick([PaymentMethod.CASH, PaymentMethod.CASH, PaymentMethod.CASH, PaymentMethod.QRIS, PaymentMethod.QRIS, PaymentMethod.TRANSFER]),
              customerName: random() < 0.3 ? pick(customerNames) : null,
              total: items.reduce((sum, i) => sum + i.subtotal, 0),
              totalCost: items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0),
              createdById: cashier.id,
              createdAt: at,
              status: voided ? SaleStatus.VOIDED : SaleStatus.COMPLETED,
              voidedAt: voided ? new Date(at.getTime() + 60_000) : null,
              voidedById: voided ? owner.id : null,
              items: { create: items },
            },
          });
          for (const [product, quantity] of lines) {
            product.stock -= quantity;
            movements.push({
              businessId: shop.id, productId: product.id, type: MovementType.SALE, quantity: -quantity,
              stockAfter: product.stock, saleId: sale.id, createdById: cashier.id, createdAt: at,
            });
          }
          if (voided) {
            for (const [product, quantity] of lines) {
              product.stock += quantity;
              movements.push({
                businessId: shop.id, productId: product.id, type: MovementType.SALE_VOID, quantity,
                stockAfter: product.stock, saleId: sale.id, createdById: owner.id, createdAt: new Date(at.getTime() + 60_000),
              });
            }
          }
        },
      });
    }
  }

  events.sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const event of events) await event.run();

  // A few products end below their minimum, so the low-stock list has something to show.
  const lowStockStory: Array<[string, number, AdjustmentReason, string]> = [
    ['Minyak Goreng 2L', 3, AdjustmentReason.DAMAGED, 'Two bottles leaked in the storeroom'],
    ['Cabai Rawit', 0, AdjustmentReason.EXPIRED, 'Gone soft, thrown away'],
    ['Telur Ayam Negeri', 4, AdjustmentReason.DAMAGED, 'Cracked during unloading'],
    ['Susu UHT Cokelat 250ml', 6, AdjustmentReason.COUNT_CORRECTION, 'Weekly stock count'],
  ];
  const adjustedAt = new Date(now.getTime() - 3 * 3_600_000);
  for (const [name, counted, reason, note] of lowStockStory) {
    const product = products.find((p) => p.name === name)!;
    const difference = counted - product.stock;
    product.stock = counted;
    movements.push({
      businessId: shop.id, productId: product.id, type: MovementType.ADJUSTMENT, quantity: difference,
      stockAfter: counted, reason, note, createdById: owner.id, createdAt: adjustedAt,
    });
  }

  await prisma.stockMovement.createMany({ data: movements });
  for (const product of products) {
    await prisma.product.update({ where: { id: product.id }, data: { stock: product.stock } });
  }
  // One archived product, to show that archiving hides it from the POS but keeps its history.
  await prisma.product.update({ where: { id: products.find((p) => p.name === 'Sapu Ijuk')!.id }, data: { archivedAt: adjustedAt } });

  // A second, much smaller shop. Its data must never appear for Toko Sumber Rejeki's users.
  const warung = await prisma.business.create({ data: { name: 'Warung Bu Tini', address: 'Jl. Melati 3, Blitar' } });
  const tini = await prisma.user.create({
    data: { businessId: warung.id, name: 'Tini Suryani', email: 'tini@warungbutini.id', passwordHash, role: Role.OWNER },
  });
  const warungCategory = await prisma.category.create({ data: { businessId: warung.id, name: 'Sembako' } });
  for (const [name, costPrice, sellPrice, stock] of [
    ['Beras Medium 5kg', 62000, 68000, 12],
    ['Minyak Goreng 1L', 17000, 19000, 20],
    ['Gula Pasir 1kg', 15500, 17000, 15],
  ] as const) {
    const product = await prisma.product.create({
      data: { businessId: warung.id, categoryId: warungCategory.id, name, sku: generateSku('Sembako'), unit: Unit.pcs, costPrice, sellPrice, stock, minStock: 5 },
    });
    await prisma.stockMovement.create({
      data: { businessId: warung.id, productId: product.id, type: MovementType.ADJUSTMENT, quantity: stock, stockAfter: stock, reason: AdjustmentReason.COUNT_CORRECTION, note: 'Opening stock count', createdById: tini.id },
    });
  }
  await prisma.supplier.create({ data: { businessId: warung.id, name: 'Toko Grosir Blitar', phone: '0342-801-221' } });

  const saleCount = await prisma.sale.count({ where: { businessId: shop.id } });
  console.log(`Seeded ${products.length} products, ${poPlan.length} purchase orders and ${saleCount} sales.`);
  console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
