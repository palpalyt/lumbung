import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { bearer, closeTestApp, createProduct, createTestApp, files, Fixture, seedFixture, TestContext } from './helpers';

describe('Suppliers and purchase orders (e2e)', () => {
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

  const createSupplier = (businessId: string, email: string | null = 'order@makmur.test') =>
    ctx.prisma.supplier.create({ data: { businessId, name: 'CV Makmur', email } });

  async function createDraft(overrides: { items?: object[]; supplierId?: string } = {}) {
    const supplier = await createSupplier(fx.shopA.id);
    const product = await createProduct(ctx.prisma, fx.shopA.id, { name: 'Beras', stock: 5, costPrice: 68000 });
    const res = await http()
      .post('/api/purchase-orders')
      .set(bearer(fx.ownerToken))
      .send({
        supplierId: overrides.supplierId ?? supplier.id,
        items: overrides.items ?? [{ productId: product.id, quantity: 20, unitCost: 70000 }],
        expectedDate: '2026-12-28',
        note: 'Before 10:00',
      });
    return { supplier, product, res };
  }

  const setStatus = (id: string, status: string, token = fx.ownerToken) =>
    http().patch(`/api/purchase-orders/${id}/status`).set(bearer(token)).send({ status });

  describe('suppliers', () => {
    it('creates, lists with search, updates and reads a supplier', async () => {
      const created = await http()
        .post('/api/suppliers')
        .set(bearer(fx.ownerToken))
        .send({ name: '  CV Beras Makmur ', contactName: 'Pak Hendra', email: 'Order@Makmur.test', phone: '0812' })
        .expect(201);
      expect(created.body).toMatchObject({ name: 'CV Beras Makmur', email: 'order@makmur.test' });
      await http().post('/api/suppliers').set(bearer(fx.ownerToken)).send({ name: 'UD Sinar Jaya' }).expect(201);

      const search = await http().get('/api/suppliers?q=hendra').set(bearer(fx.ownerToken)).expect(200);
      expect(search.body.data).toHaveLength(1);
      expect(search.body.meta).toMatchObject({ total: 1, page: 1 });

      const updated = await http().patch(`/api/suppliers/${created.body.id}`).set(bearer(fx.ownerToken)).send({ phone: '', email: '' }).expect(200);
      expect(updated.body).toMatchObject({ phone: null, email: null });
      await http().get(`/api/suppliers/${created.body.id}`).set(bearer(fx.ownerToken)).expect(200);
    });

    it('validates the body (name required, email format)', async () => {
      await http().post('/api/suppliers').set(bearer(fx.ownerToken)).send({ email: 'x@y.test' }).expect(400);
      await http().post('/api/suppliers').set(bearer(fx.ownerToken)).send({ name: 'CV X', email: 'not-an-email' }).expect(400);
    });

    it('deletes an unused supplier, archives one with purchase orders, and can restore it', async () => {
      const unused = await createSupplier(fx.shopA.id);
      expect((await http().delete(`/api/suppliers/${unused.id}`).set(bearer(fx.ownerToken)).expect(200)).body).toEqual({ archived: false });

      const { supplier } = await createDraft();
      expect((await http().delete(`/api/suppliers/${supplier.id}`).set(bearer(fx.ownerToken)).expect(200)).body).toEqual({ archived: true });
      const archived = await http().get('/api/suppliers?archived=true').set(bearer(fx.ownerToken)).expect(200);
      expect(archived.body.data.map((s: { id: string }) => s.id)).toEqual([supplier.id]);

      await http().patch(`/api/suppliers/${supplier.id}`).set(bearer(fx.ownerToken)).send({ archived: false }).expect(200);
      expect((await http().get('/api/suppliers').set(bearer(fx.ownerToken))).body.meta.total).toBe(1);
    });

    it('is owner only (403 for staff) and isolated per shop (404)', async () => {
      const supplier = await createSupplier(fx.shopA.id);
      await http().get('/api/suppliers').set(bearer(fx.staffToken)).expect(403);
      await http().post('/api/suppliers').set(bearer(fx.staffToken)).send({ name: 'CV X' }).expect(403);
      await http().get(`/api/suppliers/${supplier.id}`).set(bearer(fx.ownerBToken)).expect(404);
      await http().patch(`/api/suppliers/${supplier.id}`).set(bearer(fx.ownerBToken)).send({ name: 'Mine now' }).expect(404);
    });
  });

  describe('create and edit', () => {
    it('creates a DRAFT with a PO number and a server-computed total', async () => {
      const { res } = await createDraft();
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'DRAFT', totalCost: 20 * 70000, note: 'Before 10:00' });
      expect(res.body.number).toMatch(/^PO-\d{8}-0001$/);
      expect(res.body.items[0]).toMatchObject({ quantity: 20, unitCost: 70000, product: { name: 'Beras' } });
    });

    it('rejects a total over Rp 2.000.000.000 with "Total is too large"', async () => {
      const product = await createProduct(ctx.prisma, fx.shopA.id);
      const { res } = await createDraft({ items: [{ productId: product.id, quantity: 10_000, unitCost: 100_000_000 }] });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Total is too large');
    });

    it('rejects duplicate products, another shop\'s supplier or product, and empty items', async () => {
      const mine = await createProduct(ctx.prisma, fx.shopA.id);
      const theirs = await createProduct(ctx.prisma, fx.shopB.id);
      const theirSupplier = await createSupplier(fx.shopB.id);
      const line = (productId: string) => ({ productId, quantity: 1, unitCost: 1000 });

      expect((await createDraft({ items: [line(mine.id), line(mine.id)] })).res.status).toBe(400);
      expect((await createDraft({ items: [line(theirs.id)] })).res.status).toBe(400);
      expect((await createDraft({ items: [] })).res.status).toBe(400);
      expect((await createDraft({ supplierId: theirSupplier.id })).res.status).toBe(400);
    });

    it('edits a draft, but not an ordered PO', async () => {
      const { supplier, product, res } = await createDraft();
      const body = { supplierId: supplier.id, items: [{ productId: product.id, quantity: 5, unitCost: 69000 }], expectedDate: '' };

      const edited = await http().put(`/api/purchase-orders/${res.body.id}`).set(bearer(fx.ownerToken)).send(body).expect(200);
      expect(edited.body).toMatchObject({ totalCost: 345000, expectedDate: null });
      expect(edited.body.items).toHaveLength(1);

      await setStatus(res.body.id, 'ORDERED').expect(200);
      await http().put(`/api/purchase-orders/${res.body.id}`).set(bearer(fx.ownerToken)).send(body).expect(400);
    });

    it('is owner only for create, and staff see no costs', async () => {
      const { supplier, product, res } = await createDraft();
      await http()
        .post('/api/purchase-orders')
        .set(bearer(fx.staffToken))
        .send({ supplierId: supplier.id, items: [{ productId: product.id, quantity: 1, unitCost: 1 }] })
        .expect(403);

      const detail = await http().get(`/api/purchase-orders/${res.body.id}`).set(bearer(fx.staffToken)).expect(200);
      expect(detail.body).not.toHaveProperty('totalCost');
      expect(detail.body.items[0]).not.toHaveProperty('unitCost');
      const list = await http().get('/api/purchase-orders').set(bearer(fx.staffToken)).expect(200);
      expect(list.body.data[0]).not.toHaveProperty('totalCost');
    });
  });

  describe('status machine', () => {
    it('ORDERED emails the supplier with the PO number in the subject', async () => {
      const { res } = await createDraft();
      const ordered = await setStatus(res.body.id, 'ORDERED').expect(200);
      expect(ordered.body.status).toBe('ORDERED');
      expect(ordered.body.orderedAt).not.toBeNull();
      expect(ctx.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'order@makmur.test', subject: expect.stringContaining(res.body.number) }),
      );
    });

    it('refuses invalid moves with 400: DRAFT -> RECEIVED, RECEIVED -> CANCELLED, CANCELLED -> ORDERED', async () => {
      const first = (await createDraft()).res.body.id;
      await setStatus(first, 'RECEIVED').expect(400);
      await setStatus(first, 'ORDERED').expect(200);
      await setStatus(first, 'RECEIVED').expect(200);
      await setStatus(first, 'CANCELLED').expect(400);

      const second = (await createDraft()).res.body.id;
      await setStatus(second, 'CANCELLED').expect(200);
      await setStatus(second, 'ORDERED').expect(400);
      await setStatus(second, 'BANANA').expect(400);
    });

    it('staff can receive but not order or cancel; another shop gets 404', async () => {
      const { res } = await createDraft();
      await setStatus(res.body.id, 'ORDERED', fx.staffToken).expect(403);
      await setStatus(res.body.id, 'CANCELLED', fx.staffToken).expect(403);
      await setStatus(res.body.id, 'ORDERED', fx.ownerBToken).expect(404);
      await setStatus(res.body.id, 'ORDERED').expect(200);

      const received = await setStatus(res.body.id, 'RECEIVED', fx.staffToken).expect(200);
      expect(received.body.receivedBy.name).toBe('Rina');
    });

    it('receiving adds stock, updates the cost price and writes PURCHASE movements; twice is 400', async () => {
      const { product, res } = await createDraft();
      await setStatus(res.body.id, 'ORDERED');
      await setStatus(res.body.id, 'RECEIVED').expect(200);

      const after = await ctx.prisma.product.findUniqueOrThrow({ where: { id: product.id } });
      expect(after).toMatchObject({ stock: 25, costPrice: 70000 });
      const movements = await ctx.prisma.stockMovement.findMany({ where: { purchaseOrderId: res.body.id } });
      expect(movements).toEqual([expect.objectContaining({ type: 'PURCHASE', quantity: 20, stockAfter: 25 })]);

      await setStatus(res.body.id, 'RECEIVED').expect(400);
      expect((await ctx.prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(25);
    });
  });

  describe('list filters', () => {
    it('filters by status, supplier and dates, with pagination meta', async () => {
      const a = await createDraft();
      await createDraft();
      await setStatus(a.res.body.id, 'ORDERED');

      const list = (query: string) => http().get(`/api/purchase-orders${query}`).set(bearer(fx.ownerToken)).expect(200);
      expect((await list('?status=ORDERED')).body.meta.total).toBe(1);
      expect((await list(`?supplierId=${a.supplier.id}`)).body.meta.total).toBe(1);
      expect((await list('?from=2000-01-01&to=2000-12-31')).body.meta.total).toBe(0);
      expect((await list('?limit=1')).body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
      expect((await http().get('/api/purchase-orders').set(bearer(fx.ownerBToken))).body.meta.total).toBe(0);
    });
  });

  describe('attachments', () => {
    const documentsDir = () => join(process.env.UPLOAD_DIR!, 'documents');

    it('uploads a PDF invoice (201), serves it inline to the shop and deletes it', async () => {
      const { res } = await createDraft();
      const upload = await http()
        .post(`/api/purchase-orders/${res.body.id}/attachments`)
        .set(bearer(fx.staffToken))
        .attach('file', files.pdf, { filename: 'Faktur "Makmur".pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(upload.body).toMatchObject({ originalName: 'Faktur "Makmur".pdf', mimeType: 'application/pdf' });
      expect(upload.body.filename).toMatch(/^[0-9a-f-]{36}\.pdf$/);

      const url = `/api/purchase-orders/${res.body.id}/attachments/${upload.body.id}`;
      const file = await http().get(url).set(bearer(fx.staffToken)).expect(200);
      expect(file.headers['content-type']).toBe('application/pdf');
      expect(file.headers['content-disposition']).toBe(`inline; filename*=UTF-8''Faktur%20%22Makmur%22.pdf`);

      await http().get(url).expect(401);
      await http().get(url).set(bearer(fx.ownerBToken)).expect(404);
      await http().delete(url).set(bearer(fx.staffToken)).expect(403);
      await http().delete(url).set(bearer(fx.ownerToken)).expect(204);
      expect(readdirSync(documentsDir())).toEqual([]);
    });

    it('accepts JPEG and PNG photos of a delivery note', async () => {
      const { res } = await createDraft();
      for (const [buffer, name, type] of [
        [files.jpeg, 'nota.jpg', 'image/jpeg'],
        [files.png, 'nota.png', 'image/png'],
      ] as const) {
        await http().post(`/api/purchase-orders/${res.body.id}/attachments`).set(bearer(fx.ownerToken)).attach('file', buffer, { filename: name, contentType: type }).expect(201);
      }
      expect((await http().get(`/api/purchase-orders/${res.body.id}`).set(bearer(fx.ownerToken))).body.attachments).toHaveLength(2);
    });

    it('rejects a missing file and a wrong type (400), a file over 5 MB (413), and another shop (404)', async () => {
      const { res } = await createDraft();
      const url = `/api/purchase-orders/${res.body.id}/attachments`;
      await http().post(url).set(bearer(fx.ownerToken)).expect(400);
      await http().post(url).set(bearer(fx.ownerToken)).attach('file', files.webp, { filename: 'x.webp', contentType: 'image/webp' }).expect(400);
      const big = Buffer.alloc(5 * 1024 * 1024 + 1);
      await http().post(url).set(bearer(fx.ownerToken)).attach('file', big, { filename: 'big.pdf', contentType: 'application/pdf' }).expect(413);
      await http().post(url).set(bearer(fx.ownerBToken)).attach('file', files.pdf, { filename: 'x.pdf', contentType: 'application/pdf' }).expect(404);
      await http().get(`${url}/does-not-exist`).set(bearer(fx.ownerToken)).expect(404);
    });
  });
});
