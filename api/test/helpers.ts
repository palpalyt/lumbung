// Shared e2e test setup: builds the real app (same configureApp as main.ts), wipes the test
// database, and creates two businesses: A (owner + staff) and B (owner only, for isolation tests).
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { clearDatabase } from '../prisma/clear-database';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { MailService } from '../src/mail/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';

export const PASSWORD = 'Rahasia123';
// A low bcrypt cost keeps the tests fast; the app itself uses cost 10.
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

export interface TestContext {
  app: NestExpressApplication;
  prisma: PrismaService;
  sendMail: jest.SpyInstance;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();

  // The templates still render, but nothing is actually sent: we only check the arguments.
  const sendMail = jest.spyOn(app.get(MailService), 'send').mockResolvedValue();
  return { app, prisma: app.get(PrismaService), sendMail };
}

export function clearUploads() {
  rmSync(resolve(process.env.UPLOAD_DIR ?? './uploads-test'), { recursive: true, force: true });
}

export async function closeTestApp(ctx: TestContext) {
  await clearDatabase(ctx.prisma);
  clearUploads();
  await ctx.app.close();
}

export async function login(app: NestExpressApplication, email: string, password = PASSWORD): Promise<string> {
  const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password }).expect(200);
  return (res.body as { accessToken: string }).accessToken;
}

export async function seedFixture(ctx: TestContext) {
  await clearDatabase(ctx.prisma);
  clearUploads();
  ctx.sendMail.mockClear();

  const shopA = await ctx.prisma.business.create({ data: { name: 'Toko A' } });
  const ownerA = await ctx.prisma.user.create({
    data: { businessId: shopA.id, name: 'Owner A', email: 'owner@a.test', passwordHash, role: Role.OWNER },
  });
  const staffA = await ctx.prisma.user.create({
    data: { businessId: shopA.id, name: 'Rina', email: 'staff@a.test', passwordHash, role: Role.STAFF },
  });
  const shopB = await ctx.prisma.business.create({ data: { name: 'Toko B' } });
  const ownerB = await ctx.prisma.user.create({
    data: { businessId: shopB.id, name: 'Owner B', email: 'owner@b.test', passwordHash, role: Role.OWNER },
  });

  const [ownerToken, staffToken, ownerBToken] = await Promise.all([
    login(ctx.app, ownerA.email),
    login(ctx.app, staffA.email),
    login(ctx.app, ownerB.email),
  ]);

  return { shopA, ownerA, staffA, shopB, ownerB, ownerToken, staffToken, ownerBToken };
}

export type Fixture = Awaited<ReturnType<typeof seedFixture>>;

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

// Tiny but real files for upload tests (a 1x1 pixel image in each format, and a one-line PDF).
export const files = {
  png: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
  jpeg: Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  ),
  webp: Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'),
  pdf: Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'),
  text: Buffer.from('just some text'),
};

/** Creates a category (if needed) and a product straight in the database, for test setup. */
export async function createProduct(
  prisma: PrismaService,
  businessId: string,
  overrides: Partial<{ name: string; sku: string; stock: number; minStock: number; costPrice: number; sellPrice: number; categoryName: string }> = {},
) {
  const categoryName = overrides.categoryName ?? 'Sembako';
  const category =
    (await prisma.category.findFirst({ where: { businessId, name: categoryName } })) ??
    (await prisma.category.create({ data: { businessId, name: categoryName } }));
  return prisma.product.create({
    data: {
      businessId,
      categoryId: category.id,
      name: overrides.name ?? 'Beras Pandan Wangi 5kg',
      sku: overrides.sku ?? `SKU-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      unit: 'pack',
      costPrice: overrides.costPrice ?? 68000,
      sellPrice: overrides.sellPrice ?? 75000,
      stock: overrides.stock ?? 20,
      minStock: overrides.minStock ?? 5,
    },
  });
}
