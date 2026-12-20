import request from 'supertest';
import { sha256 } from '../src/common/hash';
import { bearer, closeTestApp, createTestApp, Fixture, login, PASSWORD, seedFixture, TestContext } from './helpers';

function refreshCookie(res: request.Response): string {
  const cookies = res.headers['set-cookie'] as unknown as string[];
  const cookie = cookies.find((c) => c.startsWith('lumbung_refresh='));
  if (!cookie) throw new Error('No refresh cookie in response');
  return cookie.split(';')[0];
}

describe('Auth (e2e)', () => {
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

  describe('register', () => {
    it('creates a business with its owner and starts a session', async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ businessName: '  Warung Baru  ', name: 'Dewi', email: 'Dewi@Warung.test', password: 'Warung123' })
        .expect(201);

      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({ name: 'Dewi', email: 'dewi@warung.test', role: 'OWNER', businessName: 'Warung Baru' });
      const cookie = res.headers['set-cookie'] as unknown as string[];
      expect(cookie[0]).toMatch(/lumbung_refresh=.+HttpOnly/);
    });

    it('rejects a weak password, a bad email and missing fields with 400', async () => {
      await http().post('/api/auth/register').send({ businessName: 'X Shop', name: 'Dewi', email: 'dewi@x.test', password: 'abcdefgh' }).expect(400);
      await http().post('/api/auth/register').send({ businessName: 'X Shop', name: 'Dewi', email: 'not-an-email', password: 'Warung123' }).expect(400);
      await http().post('/api/auth/register').send({ email: 'dewi@x.test', password: 'Warung123' }).expect(400);
    });

    it('rejects unknown fields, so a client cannot sneak in a role', async () => {
      await http()
        .post('/api/auth/register')
        .send({ businessName: 'X Shop', name: 'Dewi', email: 'dewi@x.test', password: 'Warung123', role: 'OWNER' })
        .expect(400);
    });

    it('returns 409 for an email that is already registered, and rolls back the business', async () => {
      await http()
        .post('/api/auth/register')
        .send({ businessName: 'Copy Shop', name: 'Copy', email: 'owner@a.test', password: 'Warung123' })
        .expect(409);
      expect(await ctx.prisma.business.count({ where: { name: 'Copy Shop' } })).toBe(0);
    });
  });

  describe('login', () => {
    it('returns an access token and sets the refresh cookie', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD }).expect(200);
      expect(res.body.user).toMatchObject({ role: 'OWNER', businessName: 'Toko A' });
      expect(refreshCookie(res)).toMatch(/^lumbung_refresh=/);
    });

    it('returns 401 for a wrong password or unknown email', async () => {
      await http().post('/api/auth/login').send({ email: 'owner@a.test', password: 'Salah1234' }).expect(401);
      await http().post('/api/auth/login').send({ email: 'nobody@a.test', password: PASSWORD }).expect(401);
    });

    it('returns 401 for a deactivated user', async () => {
      await ctx.prisma.user.update({ where: { id: fx.staffA.id }, data: { isActive: false } });
      await http().post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD }).expect(401);
    });
  });

  describe('protected routes', () => {
    it('returns 401 without a token and with a garbage token', async () => {
      await http().get('/api/auth/me').expect(401);
      await http().get('/api/auth/me').set(bearer('not.a.jwt')).expect(401);
    });

    it('returns the current user with a valid token', async () => {
      const res = await http().get('/api/auth/me').set(bearer(fx.staffToken)).expect(200);
      expect(res.body).toMatchObject({ email: 'staff@a.test', role: 'STAFF' });
    });

    it('returns 403 when STAFF calls an owner-only route', async () => {
      await http().get('/api/users').set(bearer(fx.staffToken)).expect(403);
    });

    it('cuts off a deactivated user immediately, even with an unexpired access token', async () => {
      await ctx.prisma.user.update({ where: { id: fx.staffA.id }, data: { isActive: false } });
      await http().get('/api/auth/me').set(bearer(fx.staffToken)).expect(401);
    });
  });

  describe('refresh and logout', () => {
    it('rotates the refresh token: the new one works, the old one is revoked', async () => {
      const loginRes = await http().post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD });
      const oldCookie = refreshCookie(loginRes);

      const refreshed = await http().post('/api/auth/refresh').set('Cookie', oldCookie).expect(200);
      expect(refreshed.body.accessToken).toEqual(expect.any(String));
      const newCookie = refreshCookie(refreshed);
      expect(newCookie).not.toBe(oldCookie);

      await http().post('/api/auth/refresh').set('Cookie', oldCookie).expect(401);
      await http().post('/api/auth/refresh').set('Cookie', newCookie).expect(200);
    });

    it('stores only the SHA-256 hash of the refresh token', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD });
      const token = refreshCookie(res).replace('lumbung_refresh=', '');
      expect(await ctx.prisma.refreshToken.count({ where: { tokenHash: sha256(token) } })).toBe(1);
      expect(await ctx.prisma.refreshToken.count({ where: { tokenHash: token } })).toBe(0);
    });

    it('returns 401 without a cookie or with a forged one', async () => {
      await http().post('/api/auth/refresh').expect(401);
      await http().post('/api/auth/refresh').set('Cookie', 'lumbung_refresh=forged').expect(401);
    });

    it('refuses to refresh for a deactivated user', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD });
      await ctx.prisma.user.update({ where: { id: fx.staffA.id }, data: { isActive: false } });
      await http().post('/api/auth/refresh').set('Cookie', refreshCookie(res)).expect(401);
    });

    it('logout revokes the refresh token', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD });
      const cookie = refreshCookie(res);
      await http().post('/api/auth/logout').set('Cookie', cookie).expect(204);
      await http().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
    });
  });

  describe('staff invite', () => {
    it('owner invites, staff accepts and can then log in', async () => {
      await http().post('/api/users/invite').set(bearer(fx.ownerToken)).send({ email: 'Budi@A.test' }).expect(201);

      // The email is mocked, so read the token from the link the mail service received.
      expect(ctx.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'budi@a.test', subject: "You're invited to join Toko A on Lumbung" }),
      );
      const html = ctx.sendMail.mock.calls[0][0].html as string;
      const token = decodeURIComponent(/token=([^"&]+)/.exec(html)![1]);

      const info = await http().get(`/api/auth/invites/${token}`).expect(200);
      expect(info.body).toEqual({ email: 'budi@a.test', businessName: 'Toko A' });

      const accepted = await http()
        .post('/api/auth/accept-invite')
        .send({ token, name: 'Budi Santoso', password: 'Budi12345' })
        .expect(201);
      expect(accepted.body.user).toMatchObject({ role: 'STAFF', businessId: fx.shopA.id });

      const accessToken = await login(ctx.app, 'budi@a.test', 'Budi12345');
      expect(accessToken).toEqual(expect.any(String));

      // An invite works only once.
      await http().post('/api/auth/accept-invite').send({ token, name: 'Budi Lagi', password: 'Budi12345' }).expect(400);
    });

    it('rejects an expired invite', async () => {
      await http().post('/api/users/invite').set(bearer(fx.ownerToken)).send({ email: 'late@a.test' }).expect(201);
      const token = decodeURIComponent(/token=([^"&]+)/.exec(ctx.sendMail.mock.calls[0][0].html as string)![1]);
      await ctx.prisma.invite.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      await http().get(`/api/auth/invites/${token}`).expect(400);
    });

    it('returns 409 when inviting an email that already has an account', async () => {
      await http().post('/api/users/invite').set(bearer(fx.ownerToken)).send({ email: 'owner@b.test' }).expect(409);
    });

    it('STAFF cannot invite (403)', async () => {
      await http().post('/api/users/invite').set(bearer(fx.staffToken)).send({ email: 'x@a.test' }).expect(403);
    });

    it('lists the team and pending invites for the owner only', async () => {
      await http().post('/api/users/invite').set(bearer(fx.ownerToken)).send({ email: 'new@a.test' }).expect(201);
      const team = await http().get('/api/users').set(bearer(fx.ownerToken)).expect(200);
      expect(team.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      const invites = await http().get('/api/users/invites').set(bearer(fx.ownerToken)).expect(200);
      expect(invites.body.data).toEqual([expect.objectContaining({ email: 'new@a.test' })]);
    });
  });

  describe('deactivate staff', () => {
    it('owner deactivates staff: their login and refresh stop working', async () => {
      const staffLogin = await http().post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD });
      await http().patch(`/api/users/${fx.staffA.id}/active`).set(bearer(fx.ownerToken)).send({ isActive: false }).expect(200);

      await http().post('/api/auth/refresh').set('Cookie', refreshCookie(staffLogin)).expect(401);
      await http().post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD }).expect(401);

      await http().patch(`/api/users/${fx.staffA.id}/active`).set(bearer(fx.ownerToken)).send({ isActive: true }).expect(200);
      await login(ctx.app, 'staff@a.test');
    });

    it('owner cannot deactivate themselves (400)', async () => {
      await http().patch(`/api/users/${fx.ownerA.id}/active`).set(bearer(fx.ownerToken)).send({ isActive: false }).expect(400);
    });

    it("another business's user is 404, not 403", async () => {
      await http().patch(`/api/users/${fx.ownerA.id}/active`).set(bearer(fx.ownerBToken)).send({ isActive: false }).expect(404);
    });
  });

  describe('business settings', () => {
    it('everyone reads, only the owner updates', async () => {
      const res = await http().get('/api/business').set(bearer(fx.staffToken)).expect(200);
      expect(res.body.name).toBe('Toko A');
      await http().patch('/api/business').set(bearer(fx.staffToken)).send({ name: 'Hacked' }).expect(403);
      const updated = await http().patch('/api/business').set(bearer(fx.ownerToken)).send({ name: 'Toko A Jaya', phone: '' }).expect(200);
      expect(updated.body).toMatchObject({ name: 'Toko A Jaya', phone: null });
    });
  });
});
