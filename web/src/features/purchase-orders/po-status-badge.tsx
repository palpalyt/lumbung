// Status colours from the design system: received = success, ordered = warning (waiting),
// cancelled = danger, draft = neutral.
import { StatusBadge } from '../../components/badge';
import type { PurchaseOrderStatus } from '../../lib/types';

const tone = { DRAFT: 'neutral', ORDERED: 'warning', RECEIVED: 'success', CANCELLED: 'danger' } as const;
const label = { DRAFT: 'Draft', ORDERED: 'Ordered', RECEIVED: 'Received', CANCELLED: 'Cancelled' } as const;

export function PoStatusBadge({ status }: { status: PurchaseOrderStatus }) {
  return <StatusBadge tone={tone[status]}>{label[status]}</StatusBadge>;
}
