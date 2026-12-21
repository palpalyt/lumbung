// The stock ledger as a table: what happened, by how much, the running balance after it,
// who did it, and a link to the sale or purchase order behind it. Used on the Stock page
// (all products) and on each product's page (its own history).
import { Link } from 'react-router';
import { DataList } from '../../components/data-list';
import { formatDateTime, humanize } from '../../lib/format';
import type { MovementType, StockMovement } from '../../lib/types';

const typeLabel: Record<MovementType, string> = {
  SALE: 'Sale',
  SALE_VOID: 'Sale voided',
  PURCHASE: 'Goods received',
  ADJUSTMENT: 'Adjustment',
};

function Source({ movement }: { movement: StockMovement }) {
  if (movement.sale) {
    return (
      <Link to={`/sales/${movement.sale.id}`} className="border-b border-ink-3 font-mono text-ink hover:border-ink">
        {movement.sale.number}
      </Link>
    );
  }
  if (movement.purchaseOrder) {
    return (
      <Link to={`/purchase-orders/${movement.purchaseOrder.id}`} className="border-b border-ink-3 font-mono text-ink hover:border-ink">
        {movement.purchaseOrder.number}
      </Link>
    );
  }
  return (
    <span className="text-ink-2">
      {movement.reason ? humanize(movement.reason) : 'Opening stock'}
      {movement.note && <span className="text-ink-3"> · {movement.note}</span>}
    </span>
  );
}

export function MovementList({ movements, showProduct }: { movements: StockMovement[]; showProduct: boolean }) {
  return (
    <DataList
      rows={movements}
      rowKey={(m) => m.id}
      columns={[
        {
          header: 'When',
          cell: (m) => (
            <div className="whitespace-nowrap">
              <p className="text-ink">{typeLabel[m.type]}</p>
              <p className="text-[13px] text-ink-3">{formatDateTime(m.createdAt)}</p>
            </div>
          ),
        },
        ...(showProduct
          ? [
              {
                header: 'Product',
                cell: (m: StockMovement) => (
                  <Link to={`/products/${m.product.id}`} className="text-ink hover:underline">
                    {m.product.name}
                  </Link>
                ),
              },
            ]
          : []),
        { header: 'Source', cell: (m) => <Source movement={m} /> },
        { header: 'By', cell: (m) => <span className="whitespace-nowrap">{m.createdBy.name}</span>, hideOnMobile: true },
        {
          header: 'Change',
          align: 'right',
          cell: (m) => (
            <span className={m.quantity < 0 ? 'text-danger' : 'text-success'}>
              {m.quantity > 0 ? '+' : ''}
              {m.quantity}
            </span>
          ),
        },
        {
          header: 'Stock after',
          align: 'right',
          cell: (m) => (
            <span className="text-ink">
              {m.stockAfter} <span className="text-ink-3">{m.product.unit}</span>
            </span>
          ),
        },
      ]}
    />
  );
}
