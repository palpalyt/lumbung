import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { escapeHtml, lowStockEmail, purchaseOrderEmail, staffInviteEmail } from './mail-templates';
import { EnvironmentVariables } from '../config/env.validation';
import { MailService } from './mail.service';

describe('email templates', () => {
  it('escapes HTML so a product or shop name cannot inject markup', () => {
    expect(escapeHtml(`<img src=x onerror="alert('x')">&`)).toBe('&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;');

    const email = staffInviteEmail({ businessName: '<b>Toko</b>', inviterName: 'Sri', link: 'http://localhost:5173/accept-invite?token=abc' });
    expect(email.html).not.toContain('<b>Toko</b>');
    expect(email.html).toContain('&lt;b&gt;Toko&lt;/b&gt;');
  });

  it('puts every item, the expected date and the total in the purchase order email', () => {
    const email = purchaseOrderEmail({
      businessName: 'Toko Sumber Rejeki',
      businessAddress: 'Jl. Merdeka 1',
      businessPhone: null,
      supplierName: 'CV Beras Makmur',
      number: 'PO-20261221-0001',
      expectedDate: new Date('2026-12-28T00:00:00+07:00'),
      note: 'Before 10:00',
      items: [
        { name: 'Beras Pandan Wangi 5kg', quantity: 20, unit: 'pack', unitCost: 68000 },
        { name: 'Gula Pasir 1kg', quantity: 10, unit: 'kg', unitCost: 15500 },
      ],
      totalCost: 1_515_000,
    });
    expect(email.subject).toBe('Purchase order PO-20261221-0001 from Toko Sumber Rejeki');
    for (const text of ['Beras Pandan Wangi 5kg', '20 pack', 'Rp 1.360.000', '28 December 2026', 'Rp 1.515.000', 'Before 10:00']) {
      expect(email.html).toContain(text);
    }
  });

  it('lists every low product with its stock and minimum', () => {
    const email = lowStockEmail({
      businessName: 'Toko A',
      link: 'http://localhost:5173/purchase-orders/new',
      items: [
        { name: 'Minyak Goreng 2L', sku: 'SEM-AAAAA', stock: 3, minStock: 10, unit: 'pcs' },
        { name: 'Telur', sku: 'SEM-BBBBB', stock: 0, minStock: 10, unit: 'kg' },
      ],
    });
    expect(email.subject).toBe('Low stock: Minyak Goreng 2L, Telur');
    expect(email.text).toContain('Telur (SEM-BBBBB): 0 kg, minimum 10');
  });
});

describe('MailService', () => {
  // A tiny stand-in for ConfigService: only get() is used by MailService.
  const config = (values: Record<string, unknown>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService<EnvironmentVariables, true>;

  afterEach(() => jest.restoreAllMocks());

  it('builds app links without a double slash', () => {
    const mail = new MailService(config({ FRONTEND_URL: 'http://localhost:5173/' }));
    expect(mail.appUrl('/accept-invite?token=x')).toBe('http://localhost:5173/accept-invite?token=x');
  });

  it('sends through the JSON transport in tests, with the configured sender', async () => {
    const mail = new MailService(config({ NODE_ENV: 'test', FRONTEND_URL: 'http://localhost:5173', MAIL_FROM: 'Lumbung <no-reply@lumbung.app>' }));
    const sendMail = jest.fn().mockResolvedValue({});
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>);

    await mail.sendStaffInvite('dewi@toko.test', { businessName: 'Toko A', inviterName: 'Sri', token: 'abc' });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: 'Lumbung <no-reply@lumbung.app>', to: 'dewi@toko.test' }));
  });

  it('never throws when SMTP fails, so a sale or order still succeeds', async () => {
    const mail = new MailService(config({ SMTP_HOST: 'smtp.broken.test', SMTP_PORT: 587, FRONTEND_URL: 'http://localhost:5173', MAIL_FROM: 'x@y.test' }));
    const sendMail = jest.fn().mockRejectedValue(new Error('connection refused'));
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>);

    await expect(mail.sendLowStockAlert(['owner@a.test'], { businessName: 'Toko A', items: [] })).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
