// Small pieces every product screen uses: the thumbnail (photo or a letter tile) and the
// stock status badge.
import { StatusBadge, type Tone } from '../../components/badge';
import { IconTile } from '../../components/icon-tile';
import { productImageUrl } from '../../lib/api';
import type { StockStatus } from '../../lib/types';

export function ProductThumb({ name, filename, size = 'md' }: { name: string; filename: string | null; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-16' : 'size-9';
  // Without a photo, a quiet letter tile keeps the column aligned without shouting.
  if (!filename) return <IconTile tone="soft" className={box}>{name.charAt(0)}</IconTile>;
  return <img src={productImageUrl(filename)} alt="" loading="lazy" className={`${box} shrink-0 rounded-tile bg-surface-2 object-cover`} />;
}

const stockLabels: Record<StockStatus, { tone: Tone; label: string }> = {
  in: { tone: 'success', label: 'In stock' },
  low: { tone: 'warning', label: 'Low stock' },
  out: { tone: 'danger', label: 'Out of stock' },
};

export function StockBadge({ status }: { status: StockStatus }) {
  const { tone, label } = stockLabels[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
