import { formatDocumentNumber, jakartaDateKey, jakartaDayRange, nextSequence, startOfJakartaDay } from './jakarta-time';

describe('jakarta-time', () => {
  it('uses the Jakarta date, not the UTC date, near midnight', () => {
    // 18:30 UTC on 20 Dec is already 01:30 on 21 Dec in Jakarta.
    expect(jakartaDateKey(new Date('2026-12-20T18:30:00Z'))).toBe('20261221');
  });

  it('finds 00:00 WIB as the start of the Jakarta day', () => {
    expect(startOfJakartaDay(new Date('2026-12-21T05:00:00Z')).toISOString()).toBe('2026-12-20T17:00:00.000Z');
  });

  it('formats document numbers with a 4-digit daily sequence', () => {
    expect(formatDocumentNumber('INV', new Date('2026-12-21T03:00:00Z'), 7)).toBe('INV-20261221-0007');
  });

  it('continues the sequence from the latest number of the day', () => {
    expect(nextSequence(undefined)).toBe(1);
    expect(nextSequence('PO-20261221-0012')).toBe(13);
  });
});

describe('jakartaDayRange', () => {
  it('covers whole Jakarta days, including the whole "to" day', () => {
    expect(jakartaDayRange('2026-12-01', '2026-12-02')).toEqual({
      gte: new Date('2026-11-30T17:00:00.000Z'),
      lt: new Date('2026-12-02T17:00:00.000Z'),
    });
    expect(jakartaDayRange()).toBeUndefined();
  });
});
