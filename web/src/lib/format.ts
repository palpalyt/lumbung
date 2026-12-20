// Display formatting. Money arrives from the API as whole Rupiah integers.
const rupiah = new Intl.NumberFormat('id-ID');

/** 25000 -> "Rp 25.000" */
export function formatRupiah(amount: number): string {
  return `Rp ${rupiah.format(amount)}`;
}

export function formatNumber(value: number): string {
  return rupiah.format(value);
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});

export function formatDate(value: string | Date): string {
  return dateFormat.format(new Date(value));
}

export function formatDateTime(value: string | Date): string {
  return dateTimeFormat.format(new Date(value));
}

/** "COUNT_CORRECTION" -> "Count correction" */
export function humanize(value: string): string {
  const text = value.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
