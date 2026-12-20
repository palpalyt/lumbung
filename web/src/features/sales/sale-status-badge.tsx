// Completed sales in green, voided ones in the danger colour.
import { StatusBadge } from '../../components/badge';
import type { SaleStatus } from '../../lib/types';

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return <StatusBadge tone={status === 'COMPLETED' ? 'success' : 'danger'}>{status === 'COMPLETED' ? 'Completed' : 'Voided'}</StatusBadge>;
}
