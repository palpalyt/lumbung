// Date helpers for the shop's local time. Indonesia's western zone (WIB) has no daylight saving,
// so Jakarta is always UTC+7 and a fixed offset is enough; no timezone library needed.
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** "20261221" for any moment of 21 Dec 2026 in Jakarta. */
export function jakartaDateKey(date: Date): string {
  return new Date(date.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10).replaceAll('-', '');
}

/** The UTC instant when the Jakarta day containing `date` began (00:00 WIB). */
export function startOfJakartaDay(date: Date): Date {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - JAKARTA_OFFSET_MS);
}

/** Builds numbers like INV-20261221-0007: prefix, Jakarta date, then a per-day sequence. */
export function formatDocumentNumber(prefix: 'INV' | 'PO', date: Date, sequence: number): string {
  return `${prefix}-${jakartaDateKey(date)}-${String(sequence).padStart(4, '0')}`;
}

/** Reads the sequence back out of the latest number of the day ("INV-20261221-0007" -> 7). */
export function nextSequence(latestNumber: string | undefined): number {
  return latestNumber ? Number(latestNumber.slice(-4)) + 1 : 1;
}
