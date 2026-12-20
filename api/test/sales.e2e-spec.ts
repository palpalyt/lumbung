import request from 'supertest';
import { bearer, closeTestApp, createProduct, createTestApp, Fixture, seedFixture, TestContext } from './helpers';

describe('Sales and stock (e2e)', () => {
  let ctx: TestContext;
  let fx: Fixture;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    fx = await seedFixture(ctx);
  });
  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const stockOf = async (id: string) => (await ctx.prisma.product.findUniqueOrThrow({ where: { id } })).stock;

  describe('record a sale', () => {
    it('lowers stock, snapshots prices, computes totals on the server and writes movements', async () => {
      const beras = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Beras', stock: 10, costPrice: 68000, sellPrice: 75000 });
      const gula = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Gula', stock: 5, costPrice: 15500, sellPrice: 17500 });

      const res = await http()
        .post('/api/sales')
        .set(bearer(fx.staffToken))
        .send({
          items: [
            { productId: beras.id, quantity: 2 },
            { productId: gula.id, quantity: 1 },
            { productId: beras.id, quantity: 1 },
          ],
          paymentMethod: 'QRIS',
          customerName: 'Bu Siti',
        })
        .expect(201);

      expect(res.body.number).toMatch(/^INV-\d{8}-0001$/);
      expect(res.body.total).toBe(3 * 75000 + 17500);
      expect(res.body.items).toHaveLength(2);
      // STAFF see the receipt but not the cost or profit.
      expect(res.body).not.toHaveProperty('totalCost');
      expect(res.body.items[0]).not.toHaveProperty('unitCost');

      expect(await stockOf(beras.id)).toBe(7);
      expect(await stockOf(gula.id)).toBe(4);
      const movements = await ctx.prisma.stockMovement.findMany({ where: { saleId: res.body.id }, orderBy: { quantity: 'asc' } });
      expect(movements).toEqual([
        expect.objectContaining({ productId: beras.id, type: 'SALE', quantity: -3, stockAfter: 7 }),
        expect.objectContaining({ productId: gula.id, type: 'SALE', quantity: -1, stockAfter: 4 }),
      ]);

      const stored = await ctx.prisma.sale.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(stored.totalCost).toBe(3 * 68000 + 15500);
    });

    it('ignores prices sent by the client', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { sellPrice: 75000 });
      await http()
        .post('/api/sales')
        .set(bearer(fx.ownerToken))
        .send({ items: [{ productId: product.id, quantity: 1, unitPrice: 1 }], paymentMethod: 'CASH', total: 1 })
        .expect(400);
    });

    it('keeps the old snapshot price after the product is repriced', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { sellPrice: 75000 });
      const sale = await http().post('/api/sales').set(bearer(fx.ownerToken)).send({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'CASH' });
      await ctx.prisma.product.update({ where: { id: product.id }, data: { sellPrice: 99000, name: 'Renamed' } });

      const res = await http().get(`/api/sales/${sale.body.id}`).set(bearer(fx.ownerToken)).expect(200);
      expect(res.body.items[0]).toMatchObject({ productName: 'Beras Pandan Wangi 5kg', unitPrice: 75000, unitCost: 68000 });
      expect(res.body.profit).toBe(7000);
    });

    it('returns 400 when selling more than the stock, and changes nothing', async () => {
      const beras = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Beras', stock: 10 });
      const gula = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Gula', stock: 2 });

      const res = await http()
        .post('/api/sales')
        .set(bearer(fx.ownerToken))
        .send({ items: [{ productId: beras.id, quantity: 3 }, { productId: gula.id, quantity: 3 }], paymentMethod: 'CASH' })
        .expect(400);
      expect(res.body.message).toBe('Not enough stock for Gula: only 2 pack left');

      // Beras was decreased first inside the transaction, and was rolled back with everything else.
      expect(await stockOf(beras.id)).toBe(10);
      expect(await stockOf(gula.id)).toBe(2);
      expect(await ctx.prisma.sale.count()).toBe(0);
      expect(await ctx.prisma.stockMovement.count()).toBe(0);
    });

    it('lets exactly one of two sales racing for the last unit succeed', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 1 });
      const sell = (token: string) =>
        http().post('/api/sales').set(bearer(token)).send({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'CASH' });

      const results = await Promise.all([sell(fx.ownerToken), sell(fx.staffToken)]);
      const statuses = results.map((r) => r.status).sort();

      expect(statuses).toEqual([201, 400]);
      expect(await stockOf(product.id)).toBe(0);
      expect(await ctx.prisma.sale.count()).toBe(1);
    });

    it('returns 400 "Total is too large" when the computed total would not fit the Int column', async () => {
      const a = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Emas A', stock: 10_000, sellPrice: 100_000_000, costPrice: 90_000_000 });
      const b = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Emas B', stock: 10_000, sellPrice: 100_000_000, costPrice: 90_000_000 });

      const res = await http()
        .post('/api/sales')
        .set(bearer(fx.ownerToken))
        .send({ items: [{ productId: a.id, quantity: 15 }, { productId: b.id, quantity: 10 }], paymentMethod: 'TRANSFER' })
        .expect(400);
      expect(res.body.message).toBe('Total is too large');
      expect(await stockOf(a.id)).toBe(10_000);
    });

    it('validates the body: no items, zero quantity, unknown payment method, quantity over the cap', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const send = (body: object) => http().post('/api/sales').set(bearer(fx.ownerToken)).send(body).expect(400);
      await send({ items: [], paymentMethod: 'CASH' });
      await send({ items: [{ productId: product.id, quantity: 0 }], paymentMethod: 'CASH' });
      await send({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'BITCOIN' });
      await send({ items: [{ productId: product.id, quantity: 10_001 }], paymentMethod: 'CASH' });
    });

    it("cannot sell another shop's product or an archived one (400)", async () => {
      const other = await createProduct(ctx.prisma, fx.shopB.id);
      const archived = await createProduct(ctx.prisma, fx.shopA.id);
      await ctx.prisma.product.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });

      for (const id of [other.id, archived.id]) {
        await http().post('/api/sales').set(bearer(fx.ownerToken)).send({ items: [{ productId: id, quantity: 1 }], paymentMethod: 'CASH' }).expect(400);
      }
      expect(await stockOf(other.id)).toBe(20);
    });

    it('numbers sales per day: 0001, 0002, ...', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const body = { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'CASH' };
      const first = await http().post('/api/sales').set(bearer(fx.ownerToken)).send(body);
      const second = await http().post('/api/sales').set(bearer(fx.ownerToken)).send(body);
      expect(first.body.number.slice(-4)).toBe('0001');
      expect(second.body.number.slice(-4)).toBe('0002');
    });
  });

  describe('void a sale', () => {
    it('owner voids: stock comes back and SALE_VOID movements are written; voiding twice is 400', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 10 });
      const sale = await http().post('/api/sales').set(bearer(fx.staffToken)).send({ items: [{ productId: product.id, quantity: 4 }], paymentMethod: 'CASH' });
      expect(await stockOf(product.id)).toBe(6);

      const res = await http().post(`/api/sales/${sale.body.id}/void`).set(bearer(fx.ownerToken)).expect(200);
      expect(res.body).toMatchObject({ status: 'VOIDED', voidedBy: { name: 'Owner A' } });
      expect(await stockOf(product.id)).toBe(10);
      expect(await ctx.prisma.stockMovement.findFirst({ where: { type: 'SALE_VOID' } })).toMatchObject({ quantity: 4, stockAfter: 10 });

      await http().post(`/api/sales/${sale.body.id}/void`).set(bearer(fx.ownerToken)).expect(400);
      expect(await stockOf(product.id)).toBe(10);
    });

    it('STAFF cannot void (403); another shop gets 404', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const sale = await http().post('/api/sales').set(bearer(fx.staffToken)).send({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'CASH' });
      await http().post(`/api/sales/${sale.body.id}/void`).set(bearer(fx.staffToken)).expect(403);
      await http().post(`/api/sales/${sale.body.id}/void`).set(bearer(fx.ownerBToken)).expect(404);
      await http().get(`/api/sales/${sale.body.id}`).set(bearer(fx.ownerBToken)).expect(404);
    });
  });

  describe('sales list', () => {
    it('searches by number or customer, filters by status, payment, cashier and date', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 100 });
      const sell = (token: string, paymentMethod: string, customerName?: string) =>
        http().post('/api/sales').set(bearer(token)).send({ items: [{ productId: product.id, quantity: 1 }], paymentMethod, customerName });
      const first = await sell(fx.ownerToken, 'CASH', 'Pak Joko');
      await sell(fx.staffToken, 'QRIS');
      await sell(fx.staffToken, 'QRIS', 'Bu Siti');
      await http().post(`/api/sales/${first.body.id}/void`).set(bearer(fx.ownerToken));

      const list = (query: string) => http().get(`/api/sales${query}`).set(bearer(fx.ownerToken)).expect(200);
      expect((await list('?q=joko')).body.meta.total).toBe(1);
      expect((await list(`?q=${first.body.number}`)).body.data[0].id).toBe(first.body.id);
      expect((await list('?status=VOIDED')).body.meta.total).toBe(1);
      expect((await list('?paymentMethod=QRIS')).body.meta.total).toBe(2);
      expect((await list(`?createdById=${fx.staffA.id}`)).body.meta.total).toBe(2);
      expect((await list('?from=2000-01-01&to=2000-01-31')).body.meta.total).toBe(0);
      expect((await list('?limit=2')).body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
      await http().get('/api/sales?from=yesterday').set(bearer(fx.ownerToken)).expect(400);

      const staffView = await http().get('/api/sales').set(bearer(fx.staffToken)).expect(200);
      expect(staffView.body.data[0]).not.toHaveProperty('totalCost');
    });
  });

  describe('stock adjustment (stock opname)', () => {
    it('sets the stock to the counted number and records the difference', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 20, minStock: 5 });
      const res = await http()
        .post('/api/stock/adjustments')
        .set(bearer(fx.ownerToken))
        .send({ productId: product.id, countedQuantity: 17, reason: 'DAMAGED', note: 'Sacks torn' })
        .expect(201);

      expect(res.body).toMatchObject({ type: 'ADJUSTMENT', quantity: -3, stockAfter: 17, reason: 'DAMAGED', note: 'Sacks torn' });
      expect(await stockOf(product.id)).toBe(17);
    });

    it('rejects a count equal to the stock, a bad reason, STAFF (403) and another shop (404)', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 20 });
      const adjust = (token: string, body: object) => http().post('/api/stock/adjustments').set(bearer(token)).send(body);
      await adjust(fx.ownerToken, { productId: product.id, countedQuantity: 20, reason: 'LOST' }).expect(400);
      await adjust(fx.ownerToken, { productId: product.id, countedQuantity: 3, reason: 'STOLEN_BY_CAT' }).expect(400);
      await adjust(fx.staffToken, { productId: product.id, countedQuantity: 3, reason: 'LOST' }).expect(403);
      await adjust(fx.ownerBToken, { productId: product.id, countedQuantity: 3, reason: 'LOST' }).expect(404);
    });

    it('the ledger shows every movement with its running balance, newest first', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { stock: 20 });
      await http().post('/api/sales').set(bearer(fx.staffToken)).send({ items: [{ productId: product.id, quantity: 5 }], paymentMethod: 'CASH' });
      await http().post('/api/stock/adjustments').set(bearer(fx.ownerToken)).send({ productId: product.id, countedQuantity: 14, reason: 'LOST' });

      const res = await http().get(`/api/stock/movements?productId=${product.id}`).set(bearer(fx.staffToken)).expect(200);
      expect(res.body.data.map((m: { type: string; quantity: number; stockAfter: number }) => [m.type, m.quantity, m.stockAfter])).toEqual([
        ['ADJUSTMENT', -1, 14],
        ['SALE', -5, 15],
      ]);
      expect(res.body.data[1].sale.number).toMatch(/^INV-/);
      expect(res.body.data[1].createdBy.name).toBe('Rina');

      const sales = await http().get('/api/stock/movements?type=SALE').set(bearer(fx.ownerToken)).expect(200);
      expect(sales.body.meta.total).toBe(1);
      const other = await http().get('/api/stock/movements').set(bearer(fx.ownerBToken)).expect(200);
      expect(other.body.meta.total).toBe(0);
    });
  });

  describe('low-stock alert email', () => {
    it('emails the owner once when a sale drops a product to its minimum, not again the same day', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Minyak Goreng 2L', stock: 7, minStock: 5 });
      const sell = (quantity: number) =>
        http().post('/api/sales').set(bearer(fx.staffToken)).send({ items: [{ productId: product.id, quantity }], paymentMethod: 'CASH' });

      await sell(1);
      expect(ctx.sendMail).not.toHaveBeenCalled();

      await sell(1);
      expect(ctx.sendMail).toHaveBeenCalledTimes(1);
      expect(ctx.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: ['owner@a.test'], subject: 'Low stock: Minyak Goreng 2L' }),
      );

      await sell(1);
      expect(ctx.sendMail).toHaveBeenCalledTimes(1);
    });

    it('also alerts after an adjustment', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Telur', stock: 30, minStock: 10 });
      await http().post('/api/stock/adjustments').set(bearer(fx.ownerToken)).send({ productId: product.id, countedQuantity: 4, reason: 'DAMAGED' });
      expect(ctx.sendMail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Low stock: Telur' }));
    });
  });
});
