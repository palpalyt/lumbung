import request from 'supertest';
import { bearer, closeTestApp, createProduct, createTestApp, files, Fixture, seedFixture, TestContext } from './helpers';

describe('Dashboard (e2e)', () => {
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

  const sell = (token: string, productId: string, quantity: number) =>
    http().post('/api/sales').set(bearer(token)).send({ items: [{ productId, quantity }], paymentMethod: 'CASH' }).expect(201);

  describe('owner dashboard', () => {
    it('counts completed sales only, and values the inventory at cost', async () => {
      const beras = await createProduct(ctx.prisma, fx.shopA.id, { stock: 10, costPrice: 68_000, sellPrice: 75_000 });
      await sell(fx.staffToken, beras.id, 2);
      const voided = await sell(fx.ownerToken, beras.id, 3);
      await http().post(`/api/sales/${voided.body.id}/void`).set(bearer(fx.ownerToken)).expect(200);

      const res = await http().get('/api/dashboard').set(bearer(fx.ownerToken)).expect(200);
      const expected = { revenue: 150_000, profit: 14_000, salesCount: 1, averageSale: 150_000 };
      expect(res.body.periods).toEqual({ today: expected, week: expected, month: expected });
      expect(res.body.inventoryValue).toBe(8 * 68_000);
      expect(res.body.chart).toHaveLength(30);
      expect(res.body.chart.at(-1)).toMatchObject({ revenue: 150_000, profit: 14_000 });
      expect(res.body.topProducts.byQuantity[0]).toMatchObject({ productId: beras.id, quantity: 2, profit: 14_000 });
    });

    it('lists low-stock products and the onboarding checklist', async () => {
      await createProduct(ctx.prisma, fx.shopA.id, { name: 'Telur', stock: 2, minStock: 10 });
      await createProduct(ctx.prisma, fx.shopA.id, { name: 'Gula', stock: 50, minStock: 10 });

      const res = await http().get('/api/dashboard').set(bearer(fx.ownerToken)).expect(200);
      expect(res.body.lowStock.map((p: { name: string }) => p.name)).toEqual(['Telur']);
      expect(res.body.onboarding).toEqual({ addProduct: true, addSupplier: false, inviteStaff: true, firstSale: false });
    });

    it('is owner only (403 for staff) and shows nothing from another shop', async () => {
      await http().get('/api/dashboard').set(bearer(fx.staffToken)).expect(403);
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      await sell(fx.ownerToken, product.id, 1);
      const other = await http().get('/api/dashboard').set(bearer(fx.ownerBToken)).expect(200);
      expect(other.body.periods.month.revenue).toBe(0);
    });
  });

  it("staff dashboard shows only the staff member's own sales today", async () => {
    const product = await createProduct(ctx.prisma, fx.shopA.id, { sellPrice: 10_000, stock: 50, minStock: 0 });
    await sell(fx.staffToken, product.id, 2);
    await sell(fx.ownerToken, product.id, 5);

    const res = await http().get('/api/dashboard/staff').set(bearer(fx.staffToken)).expect(200);
    expect(res.body).toEqual({ mySalesToday: { revenue: 20_000, salesCount: 1 }, lowStock: [] });
  });

  it('full flow: register, supplier, product with image, PO sent and received, sales until low stock, dashboard', async () => {
    // A new shop signs up.
    const register = await http()
      .post('/api/auth/register')
      .send({ businessName: 'Toko Baru', name: 'Bu Ani', email: 'ani@baru.test', password: 'Rahasia123' })
      .expect(201);
    const token: string = register.body.accessToken;
    const auth = bearer(token);

    // Supplier, category and a product with a photo.
    const supplier = await http().post('/api/suppliers').set(auth).send({ name: 'CV Telur Jaya', email: 'order@telurjaya.test' }).expect(201);
    const category = await http().post('/api/categories').set(auth).send({ name: 'Sembako' }).expect(201);
    const product = await http()
      .post('/api/products')
      .set(auth)
      .send({ name: 'Telur Ayam', categoryId: category.body.id, unit: 'kg', costPrice: 25_000, sellPrice: 28_000, stock: 0, minStock: 5 })
      .expect(201);
    await http()
      .post(`/api/products/${product.body.id}/images`)
      .set(auth)
      .attach('images', files.png, { filename: 'telur.png', contentType: 'image/png' })
      .expect(201);

    // Order 10 kg, send it (the supplier gets an email), attach the invoice, receive it.
    const po = await http()
      .post('/api/purchase-orders')
      .set(auth)
      .send({ supplierId: supplier.body.id, items: [{ productId: product.body.id, quantity: 10, unitCost: 26_000 }] })
      .expect(201);
    await http().patch(`/api/purchase-orders/${po.body.id}/status`).set(auth).send({ status: 'ORDERED' }).expect(200);
    expect(ctx.sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'order@telurjaya.test' }));
    await http()
      .post(`/api/purchase-orders/${po.body.id}/attachments`)
      .set(auth)
      .attach('file', files.pdf, { filename: 'faktur.pdf', contentType: 'application/pdf' })
      .expect(201);
    await http().patch(`/api/purchase-orders/${po.body.id}/status`).set(auth).send({ status: 'RECEIVED' }).expect(200);

    // Sell until the stock reaches the minimum: the owner is warned by email.
    await sell(token, product.body.id, 3);
    await sell(token, product.body.id, 2);
    expect(ctx.sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: ['ani@baru.test'], subject: 'Low stock: Telur Ayam' }));

    // 5 kg sold at Rp 28.000, bought at Rp 26.000 (the received PO set the cost price).
    const dashboard = await http().get('/api/dashboard').set(auth).expect(200);
    expect(dashboard.body.periods.today).toEqual({ revenue: 140_000, profit: 10_000, salesCount: 2, averageSale: 70_000 });
    expect(dashboard.body.inventoryValue).toBe(5 * 26_000);
    expect(dashboard.body.lowStock).toEqual([expect.objectContaining({ name: 'Telur Ayam', stock: 5, minStock: 5 })]);
    expect(dashboard.body.onboarding).toEqual({ addProduct: true, addSupplier: true, inviteStaff: false, firstSale: true });
  });
});
