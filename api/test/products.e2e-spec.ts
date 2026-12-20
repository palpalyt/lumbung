import request from 'supertest';
import { bearer, closeTestApp, createProduct, createTestApp, Fixture, seedFixture, TestContext } from './helpers';

describe('Products and categories (e2e)', () => {
  let ctx: TestContext;
  let fx: Fixture;
  let categoryId: string;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    fx = await seedFixture(ctx);
    categoryId = (await ctx.prisma.category.create({ data: { businessId: fx.shopA.id, name: 'Sembako' } })).id;
  });
  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const validProduct = () => ({
    name: 'Minyak Goreng 2L',
    categoryId,
    unit: 'pcs',
    costPrice: 34000,
    sellPrice: 38000,
    stock: 12,
    minStock: 5,
  });

  describe('create', () => {
    it('creates a product, generates an SKU and writes the opening stock movement', async () => {
      const res = await http().post('/api/products').set(bearer(fx.ownerToken)).send(validProduct()).expect(201);

      expect(res.body).toMatchObject({ name: 'Minyak Goreng 2L', stock: 12, costPrice: 34000, stockStatus: 'in' });
      expect(res.body.sku).toMatch(/^SEM-[0-9A-Z]{5}$/);
      const movements = await ctx.prisma.stockMovement.findMany({ where: { productId: res.body.id } });
      expect(movements).toEqual([expect.objectContaining({ type: 'ADJUSTMENT', quantity: 12, stockAfter: 12 })]);
    });

    it('returns 400 for missing fields, a negative price and a price above the cap', async () => {
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ name: 'No price' }).expect(400);
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), sellPrice: -1 }).expect(400);
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), sellPrice: 100_000_001 }).expect(400);
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), stock: 10_001 }).expect(400);
    });

    it('returns 409 for an SKU that already exists in the same shop', async () => {
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), sku: 'MG-2L' }).expect(201);
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), sku: 'mg-2l' }).expect(409);
    });

    it("returns 404 when the category belongs to another shop", async () => {
      const otherCategory = await ctx.prisma.category.create({ data: { businessId: fx.shopB.id, name: 'Lain' } });
      await http().post('/api/products').set(bearer(fx.ownerToken)).send({ ...validProduct(), categoryId: otherCategory.id }).expect(404);
    });

    it('STAFF cannot create products (403)', async () => {
      await http().post('/api/products').set(bearer(fx.staffToken)).send(validProduct()).expect(403);
    });
  });

  describe('read, update and archive', () => {
    it('reads one product, and 404 for an unknown id', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const res = await http().get(`/api/products/${product.id}`).set(bearer(fx.ownerToken)).expect(200);
      expect(res.body).toMatchObject({ id: product.id, costPrice: 68000, category: { name: 'Sembako' }, images: [] });
      await http().get('/api/products/does-not-exist').set(bearer(fx.ownerToken)).expect(404);
    });

    it('never sends costPrice to STAFF, in the list or the detail', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const detail = await http().get(`/api/products/${product.id}`).set(bearer(fx.staffToken)).expect(200);
      expect(detail.body).not.toHaveProperty('costPrice');
      expect(detail.body.sellPrice).toBe(75000);

      const list = await http().get('/api/products').set(bearer(fx.staffToken)).expect(200);
      expect(list.body.data[0]).not.toHaveProperty('costPrice');
    });

    it('updates fields, and refuses a direct stock change (stock only moves through the ledger)', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const res = await http()
        .patch(`/api/products/${product.id}`)
        .set(bearer(fx.ownerToken))
        .send({ name: '  Beras Premium 5kg ', sellPrice: 80000 })
        .expect(200);
      expect(res.body).toMatchObject({ name: 'Beras Premium 5kg', sellPrice: 80000 });

      await http().patch(`/api/products/${product.id}`).set(bearer(fx.ownerToken)).send({ stock: 999 }).expect(400);
    });

    it('deletes a product that was never sold or ordered', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const res = await http().delete(`/api/products/${product.id}`).set(bearer(fx.ownerToken)).expect(200);
      expect(res.body).toEqual({ archived: false });
      expect(await ctx.prisma.product.count({ where: { id: product.id } })).toBe(0);
    });

    it('archives a product that has sales, and can bring it back', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      await ctx.prisma.sale.create({
        data: {
          businessId: fx.shopA.id,
          number: 'INV-20261221-0001',
          paymentMethod: 'CASH',
          total: 75000,
          totalCost: 68000,
          createdById: fx.ownerA.id,
          items: { create: { productId: product.id, productName: product.name, unitPrice: 75000, unitCost: 68000, quantity: 1, subtotal: 75000 } },
        },
      });

      const res = await http().delete(`/api/products/${product.id}`).set(bearer(fx.ownerToken)).expect(200);
      expect(res.body).toEqual({ archived: true });

      const active = await http().get('/api/products').set(bearer(fx.ownerToken)).expect(200);
      expect(active.body.meta.total).toBe(0);
      const archived = await http().get('/api/products?archived=true').set(bearer(fx.ownerToken)).expect(200);
      expect(archived.body.data).toHaveLength(1);

      await http().patch(`/api/products/${product.id}`).set(bearer(fx.ownerToken)).send({ archived: false }).expect(200);
      const back = await http().get('/api/products').set(bearer(fx.ownerToken)).expect(200);
      expect(back.body.meta.total).toBe(1);
    });
  });

  describe('tenant isolation', () => {
    it("business B gets 404 when reading, updating or deleting business A's product", async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      await http().get(`/api/products/${product.id}`).set(bearer(fx.ownerBToken)).expect(404);
      await http().patch(`/api/products/${product.id}`).set(bearer(fx.ownerBToken)).send({ name: 'Taken over' }).expect(404);
      await http().delete(`/api/products/${product.id}`).set(bearer(fx.ownerBToken)).expect(404);

      const list = await http().get('/api/products').set(bearer(fx.ownerBToken)).expect(200);
      expect(list.body.meta.total).toBe(0);
      expect((await ctx.prisma.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe('Beras Pandan Wangi 5kg');
    });
  });

  describe('search, filters, sort and pagination', () => {
    beforeEach(async () => {
      await createProduct(ctx.prisma, fx.shopA.id, { name: 'Gula Pasir 1kg', sku: 'GUL-1', stock: 0, minStock: 5, sellPrice: 17500 });
      await createProduct(ctx.prisma, fx.shopA.id, { name: 'Beras Rojolele', sku: 'BER-2', stock: 3, minStock: 5, sellPrice: 80000 });
      await createProduct(ctx.prisma, fx.shopA.id, { name: 'Kopi Bubuk', sku: 'KOP-3', stock: 50, minStock: 5, sellPrice: 17000, categoryName: 'Minuman' });
    });

    it('searches by name or SKU, case-insensitively', async () => {
      const byName = await http().get('/api/products?q=gula').set(bearer(fx.ownerToken)).expect(200);
      expect(byName.body.data.map((p: { name: string }) => p.name)).toEqual(['Gula Pasir 1kg']);
      const bySku = await http().get('/api/products?q=kop-3').set(bearer(fx.ownerToken)).expect(200);
      expect(bySku.body.data).toHaveLength(1);
    });

    it('filters by stock status and category', async () => {
      const out = await http().get('/api/products?stockStatus=out').set(bearer(fx.ownerToken)).expect(200);
      expect(out.body.data.map((p: { sku: string }) => p.sku)).toEqual(['GUL-1']);
      const low = await http().get('/api/products?stockStatus=low').set(bearer(fx.ownerToken)).expect(200);
      expect(low.body.data.map((p: { sku: string }) => p.sku)).toEqual(['BER-2']);
      const inStock = await http().get('/api/products?stockStatus=in').set(bearer(fx.ownerToken)).expect(200);
      expect(inStock.body.data.map((p: { sku: string }) => p.sku)).toEqual(['KOP-3']);

      const drinks = await ctx.prisma.category.findFirstOrThrow({ where: { name: 'Minuman' } });
      const byCategory = await http().get(`/api/products?categoryId=${drinks.id}`).set(bearer(fx.ownerToken)).expect(200);
      expect(byCategory.body.data).toHaveLength(1);
    });

    it('sorts by price and stock', async () => {
      const byPrice = await http().get('/api/products?sort=price').set(bearer(fx.ownerToken)).expect(200);
      expect(byPrice.body.data.map((p: { sellPrice: number }) => p.sellPrice)).toEqual([17000, 17500, 80000]);
      const byStock = await http().get('/api/products?sort=stock').set(bearer(fx.ownerToken)).expect(200);
      expect(byStock.body.data.map((p: { stock: number }) => p.stock)).toEqual([0, 3, 50]);
    });

    it('paginates with correct meta, and rejects a limit above 100', async () => {
      const page2 = await http().get('/api/products?limit=2&page=2').set(bearer(fx.ownerToken)).expect(200);
      expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect(page2.body.data).toHaveLength(1);
      await http().get('/api/products?limit=101').set(bearer(fx.ownerToken)).expect(400);
      await http().get('/api/products?sort=random').set(bearer(fx.ownerToken)).expect(400);
    });
  });

  describe('categories', () => {
    it('lists categories with product counts for everyone', async () => {
      await createProduct(ctx.prisma, fx.shopA.id);
      const res = await http().get('/api/categories').set(bearer(fx.staffToken)).expect(200);
      expect(res.body.data).toEqual([expect.objectContaining({ name: 'Sembako', productCount: 1 })]);
    });

    it('owner creates and renames; a duplicate name is 409; STAFF gets 403', async () => {
      const created = await http().post('/api/categories').set(bearer(fx.ownerToken)).send({ name: 'Minuman' }).expect(201);
      await http().patch(`/api/categories/${created.body.id}`).set(bearer(fx.ownerToken)).send({ name: 'Minuman Dingin' }).expect(200);
      await http().post('/api/categories').set(bearer(fx.ownerToken)).send({ name: 'Sembako' }).expect(409);
      await http().post('/api/categories').set(bearer(fx.staffToken)).send({ name: 'Snacks' }).expect(403);
    });

    it('refuses to delete a category that still has products (409), deletes an empty one (204)', async () => {
      await createProduct(ctx.prisma, fx.shopA.id);
      await http().delete(`/api/categories/${categoryId}`).set(bearer(fx.ownerToken)).expect(409);

      const empty = await http().post('/api/categories').set(bearer(fx.ownerToken)).send({ name: 'Kosong' });
      await http().delete(`/api/categories/${empty.body.id}`).set(bearer(fx.ownerToken)).expect(204);
      await http().delete(`/api/categories/${categoryId}`).set(bearer(fx.ownerBToken)).expect(404);
    });
  });
});
