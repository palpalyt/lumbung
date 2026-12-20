// HTML email templates in the app's visual style (grey surfaces, mono labels, pink button).
// Every value that came from a user is passed through escapeHtml, so a product called
// "<script>" shows up as text in the email instead of becoming markup.
import { formatRupiah } from '../common/money';

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const font = "font-family: Geist, -apple-system, 'Segoe UI', Arial, sans-serif;";
const mono = "font-family: 'Geist Mono', Consolas, 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.6px;";

function layout(label: string, heading: string, body: string): string {
  return `<!doctype html>
<html><body style="margin:0; padding:32px 16px; background:#F3F3F1; ${font} color:#4A4A4A; font-size:15px; line-height:1.5;">
  <div style="max-width:560px; margin:0 auto;">
    <div style="margin-bottom:20px;">
      <span style="display:inline-block; width:36px; height:36px; line-height:36px; text-align:center; background:#1D1D1D; color:#F8A5C6; border-radius:10px; ${mono} font-size:16px;">L</span>
      <span style="margin-left:10px; color:#1A1A1A; font-size:18px; font-weight:500; vertical-align:middle;">Lumbung</span>
    </div>
    <div style="background:#EBEBE9; border-radius:14px; padding:28px;">
      <div style="${mono} font-size:12px; color:#9A9A9A;">${label}</div>
      <h1 style="margin:8px 0 16px; color:#1A1A1A; font-size:26px; font-weight:500; letter-spacing:-0.5px; line-height:1.2;">${heading}</h1>
      ${body}
    </div>
    <p style="margin:16px 4px 0; color:#9A9A9A; font-size:13px;">Sent by Lumbung, the stock and sales book for small shops.</p>
  </div>
</body></html>`;
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block; margin-top:8px; padding:14px 24px; background:#F8A5C6; color:#1A1A1A; border-radius:10px; text-decoration:none; ${mono} font-size:14px;">${label}</a>`;
}

function table(headers: string[], rows: string[][], alignRightFrom: number): string {
  const cell = (value: string, index: number, tag: 'th' | 'td') => {
    const align = index >= alignRightFrom ? 'right' : 'left';
    const style = tag === 'th' ? `${mono} font-size:12px; color:#4A4A4A; background:#E8E8E6;` : 'color:#1A1A1A; border-top:1px solid #C9C9C6;';
    return `<${tag} style="padding:10px 12px; text-align:${align}; ${style}">${value}</${tag}>`;
  };
  return `<table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:14px;">
    <tr>${headers.map((h, i) => cell(h, i, 'th')).join('')}</tr>
    ${rows.map((row) => `<tr>${row.map((v, i) => cell(v, i, 'td')).join('')}</tr>`).join('')}
  </table>`;
}

export function staffInviteEmail(params: { businessName: string; inviterName: string; link: string }): EmailContent {
  const shop = escapeHtml(params.businessName);
  const inviter = escapeHtml(params.inviterName);
  return {
    subject: `You're invited to join ${params.businessName} on Lumbung`,
    html: layout(
      'Staff invite',
      `Join ${shop}`,
      `<p>${inviter} added you as staff at <strong>${shop}</strong>. You'll be able to record sales and receive deliveries.</p>
       <p>Set your name and password to get started. The link works for 48 hours.</p>
       ${button(params.link, 'Accept invite')}`,
    ),
    text: `${params.inviterName} invited you to join ${params.businessName} on Lumbung.\nAccept within 48 hours: ${params.link}`,
  };
}

export interface PurchaseOrderEmailItem {
  name: string;
  quantity: number;
  unit: string;
  unitCost: number;
}

export function purchaseOrderEmail(params: {
  businessName: string;
  businessAddress: string | null;
  businessPhone: string | null;
  supplierName: string;
  number: string;
  expectedDate: Date | null;
  note: string | null;
  items: PurchaseOrderEmailItem[];
  totalCost: number;
}): EmailContent {
  const expected = params.expectedDate
    ? params.expectedDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
    : 'As soon as possible';
  const rows = params.items.map((item) => [
    escapeHtml(item.name),
    `${item.quantity} ${item.unit}`,
    formatRupiah(item.unitCost),
    formatRupiah(item.quantity * item.unitCost),
  ]);
  const contact = [params.businessAddress, params.businessPhone].filter(Boolean).map((v) => escapeHtml(v!)).join(' · ');
  return {
    subject: `Purchase order ${params.number} from ${params.businessName}`,
    html: layout(
      `Purchase order · <span style="color:#EC4F8F;">${params.number}</span>`,
      `Order from ${escapeHtml(params.businessName)}`,
      `<p>Hello ${escapeHtml(params.supplierName)}, please prepare the items below.</p>
       <p><span style="${mono} font-size:12px; color:#9A9A9A;">Expected delivery</span><br><strong style="color:#1A1A1A;">${expected}</strong></p>
       ${table(['Item', 'Qty', 'Unit cost', 'Subtotal'], rows, 1)}
       <p style="text-align:right; color:#1A1A1A; font-size:16px;"><span style="${mono} font-size:12px; color:#9A9A9A;">Total</span>&nbsp; <strong>${formatRupiah(params.totalCost)}</strong></p>
       ${params.note ? `<p><span style="${mono} font-size:12px; color:#9A9A9A;">Note</span><br>${escapeHtml(params.note)}</p>` : ''}
       ${contact ? `<p style="color:#9A9A9A;">${contact}</p>` : ''}`,
    ),
    text: [
      `Purchase order ${params.number} from ${params.businessName}`,
      `Expected delivery: ${expected}`,
      ...params.items.map((i) => `- ${i.name}: ${i.quantity} ${i.unit} x ${formatRupiah(i.unitCost)}`),
      `Total: ${formatRupiah(params.totalCost)}`,
      params.note ? `Note: ${params.note}` : '',
    ].join('\n'),
  };
}

export interface LowStockEmailItem {
  name: string;
  sku: string;
  stock: number;
  minStock: number;
  unit: string;
}

export function lowStockEmail(params: { businessName: string; items: LowStockEmailItem[]; link: string }): EmailContent {
  const rows = params.items.map((item) => [
    `${escapeHtml(item.name)}<br><span style="${mono} font-size:12px; color:#9A9A9A;">${escapeHtml(item.sku)}</span>`,
    `<strong style="color:${item.stock === 0 ? '#C2185B' : '#1A1A1A'};">${item.stock} ${item.unit}</strong>`,
    `${item.minStock} ${item.unit}`,
  ]);
  const names = params.items.map((i) => i.name).join(', ');
  return {
    subject: `Low stock: ${names}`,
    html: layout(
      'Low stock alert',
      params.items.length === 1 ? 'Time to restock one product' : `Time to restock ${params.items.length} products`,
      `<p>These products at <strong>${escapeHtml(params.businessName)}</strong> are at or below their minimum stock.</p>
       ${table(['Product', 'In stock', 'Minimum'], rows, 1)}
       ${button(params.link, 'Create a purchase order')}`,
    ),
    text: `Low stock at ${params.businessName}:\n${params.items
      .map((i) => `- ${i.name} (${i.sku}): ${i.stock} ${i.unit}, minimum ${i.minStock}`)
      .join('\n')}\n${params.link}`,
  };
}
