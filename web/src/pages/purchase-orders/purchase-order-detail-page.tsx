// One purchase order: items on the left, supplier and timeline on the right, the next status
// action at the top, and the supplier's invoice or delivery note as attachments underneath.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button, buttonClass } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { DOCUMENT_RULES, FileDropzone } from '../../components/file-dropzone';
import { FileIcon } from '../../components/icons';
import { PageHeader } from '../../components/page-header';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { useCurrentUser } from '../../features/auth/auth-context';
import { PoStatusBadge } from '../../features/purchase-orders/po-status-badge';
import { api, apiBlob } from '../../lib/api';
import { formatDate, formatDateTime, formatRupiah } from '../../lib/format';
import type { Attachment, PurchaseOrderDetail, PurchaseOrderStatus } from '../../lib/types';
import { NotFoundPage } from '../error-pages';

type NextStatus = Exclude<PurchaseOrderStatus, 'DRAFT'>;

function confirmCopy(order: PurchaseOrderDetail, status: NextStatus) {
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  switch (status) {
    case 'ORDERED':
      return {
        title: `Send ${order.number}?`,
        body: order.supplier.email
          ? `It will be emailed to ${order.supplier.name} at ${order.supplier.email}. After that it can no longer be edited.`
          : `${order.supplier.name} has no email address, so nothing will be emailed; send it to them yourself. After this it can no longer be edited.`,
        action: 'Send order',
      };
    case 'RECEIVED':
      return {
        title: 'Did everything arrive?',
        body: `${units} units across ${order.items.length} products will be added to stock, and each product's cost price becomes the price on this order.`,
        action: 'Mark received',
      };
    case 'CANCELLED':
      return { title: `Cancel ${order.number}?`, body: 'The order stays on record as cancelled. No stock changes.', action: 'Cancel order' };
  }
}

function AttachmentRow({ orderId, attachment, canDelete }: { orderId: string; attachment: Attachment; canDelete: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const url = `/purchase-orders/${orderId}/attachments/${attachment.id}`;

  // The file needs the login token, so fetch it ourselves and open the result. The tab is
  // opened first, inside the click, so pop-up blockers allow it.
  async function open() {
    const tab = window.open('', '_blank');
    try {
      const blob = await apiBlob(url);
      const objectUrl = URL.createObjectURL(blob);
      if (tab) tab.location.href = objectUrl;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (error) {
      tab?.close();
      toast((error as Error).message, 'error');
    }
  }

  const remove = useMutation({
    mutationFn: () => api(url, { method: 'DELETE' }),
    onSuccess: () => {
      toast(`${attachment.originalName} removed`);
      void queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
    },
    onError: (error) => toast(error.message, 'error'),
  });

  return (
    <li className="flex items-center gap-3 rounded-card bg-surface p-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-tile bg-dark text-accent">
        <FileIcon />
      </span>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={open} className="max-w-full truncate border-b border-ink-3 text-left text-ink hover:border-ink">
          {attachment.originalName}
        </button>
        <p className="text-[14px] text-ink-3">
          {Math.max(1, Math.round(attachment.size / 1024))} KB · {attachment.uploadedBy.name} · {formatDateTime(attachment.createdAt)}
        </p>
      </div>
      {canDelete && (
        <Button size="sm" variant="danger" pending={remove.isPending} pendingLabel="…" onClick={() => remove.mutate()}>
          Remove
        </Button>
      )}
    </li>
  );
}

function Attachments({ order, canDelete }: { order: PurchaseOrderDetail; canDelete: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return api<Attachment>(`/purchase-orders/${order.id}/attachments`, { method: 'POST', body: form });
    },
    onSuccess: (attachment) => {
      setFiles([]);
      toast(`${attachment.originalName} attached`);
      void queryClient.invalidateQueries({ queryKey: ['purchase-order', order.id] });
    },
    onError: (error) => toast(error.message, 'error'),
  });

  return (
    <section aria-labelledby="attachments-heading" className="mt-12 flex flex-col gap-4">
      <div>
        <h2 id="attachments-heading" className="text-heading">
          Invoice and delivery notes
        </h2>
        <p className="text-ink-3">Attach the supplier’s invoice or a photo of the delivery note, so the paperwork lives with the order.</p>
      </div>
      {order.attachments.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {order.attachments.map((attachment) => (
            <AttachmentRow key={attachment.id} orderId={order.id} attachment={attachment} canDelete={canDelete} />
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-3">
        <FileDropzone id="attachment" files={files} onChange={setFiles} rules={DOCUMENT_RULES} />
        {files.length > 0 && (
          <div className="flex justify-end">
            <Button variant="secondary" pending={upload.isPending} pendingLabel="Uploading…" onClick={() => upload.mutate(files[0])}>
              Upload
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

export function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const user = useCurrentUser();
  const isOwner = user.role === 'OWNER';
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState<NextStatus | null>(null);
  const [changed, setChanged] = useState(false);

  const query = useQuery({ queryKey: ['purchase-order', id], queryFn: () => api<PurchaseOrderDetail>(`/purchase-orders/${id}`) });

  const changeStatus = useMutation({
    mutationFn: (status: NextStatus) => api<PurchaseOrderDetail>(`/purchase-orders/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: (order) => {
      queryClient.setQueryData(['purchase-order', id], order);
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      if (order.status === 'RECEIVED') {
        void queryClient.invalidateQueries({ queryKey: ['products'] });
        void queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
      setConfirm(null);
      setChanged(true);
      setTimeout(() => setChanged(false), 1200);
      const message = {
        ORDERED: order.supplier.email ? `${order.number} emailed to ${order.supplier.name}` : `${order.number} marked as ordered`,
        RECEIVED: `Goods received. Stock updated for ${order.items.length} products.`,
        CANCELLED: `${order.number} cancelled`,
        DRAFT: '',
      }[order.status];
      toast(message);
    },
    onError: (error) => toast(error.message, 'error'),
  });

  if (query.isError) return <NotFoundPage />;
  if (!query.data) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-72 rounded-section" />
      </div>
    );
  }

  const order = query.data;
  const copy = confirm ? confirmCopy(order, confirm) : null;

  // One primary action per screen: the natural next step for this status.
  const actions = (
    <>
      {order.status === 'DRAFT' && isOwner && (
        <>
          <Link to={`/purchase-orders/${order.id}/edit`} className={buttonClass('secondary')}>
            Edit
          </Link>
          <Button variant="danger" onClick={() => setConfirm('CANCELLED')}>
            Cancel
          </Button>
          <Button success={changed} onClick={() => setConfirm('ORDERED')}>
            Send to supplier
          </Button>
        </>
      )}
      {order.status === 'ORDERED' && (
        <>
          {isOwner && (
            <Button variant="danger" onClick={() => setConfirm('CANCELLED')}>
              Cancel
            </Button>
          )}
          <Button success={changed} onClick={() => setConfirm('RECEIVED')}>
            Mark received
          </Button>
        </>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        back={{ to: '/purchase-orders', label: 'Purchase orders' }}
        eyebrow={<PoStatusBadge status={order.status} />}
        title={<span className="font-mono tracking-normal">{order.number}</span>}
        description={`From ${order.supplier.name} · written ${formatDate(order.createdAt)} by ${order.createdBy.name}`}
        actions={actions}
      />

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title={copy?.title ?? ''}>
        {copy && confirm && (
          <>
            <p>{copy.body}</p>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Back
              </Button>
              <Button
                variant={confirm === 'CANCELLED' ? 'danger' : 'primary'}
                pending={changeStatus.isPending}
                pendingLabel="Saving…"
                onClick={() => changeStatus.mutate(confirm)}
              >
                {copy.action}
              </Button>
            </div>
          </>
        )}
      </Dialog>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-section bg-surface p-5 sm:p-8">
          <ul className="flex flex-col divide-y divide-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
                <div className="min-w-0">
                  <Link to={`/products/${item.product.id}`} className="text-ink hover:underline">
                    {item.product.name}
                  </Link>
                  <p className="text-[14px] text-ink-3">
                    <span className="font-mono">{item.product.sku}</span> · {item.quantity} {item.product.unit}
                    {item.unitCost !== undefined && ` × ${formatRupiah(item.unitCost)}`}
                  </p>
                </div>
                {item.unitCost !== undefined ? (
                  <span className="text-ink">{formatRupiah(item.quantity * item.unitCost)}</span>
                ) : (
                  <span className="text-ink">
                    {item.quantity} {item.product.unit}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {order.totalCost !== undefined && (
            <div className="mt-4 flex items-baseline justify-between border-t border-ink pt-4">
              <span className="label-mono text-ink">Total</span>
              <span className="text-title font-medium text-ink">{formatRupiah(order.totalCost)}</span>
            </div>
          )}
          {order.note && <p className="mt-6 rounded-card border border-line p-4">“{order.note}”</p>}
        </section>

        <aside className="flex h-fit flex-col gap-5 rounded-section bg-dark p-6 text-on-dark-2 sm:p-8">
          <div>
            <p className="tag-mono text-on-dark-3">Supplier</p>
            <p className="mt-1 text-heading text-on-dark">{order.supplier.name}</p>
            <p>{[order.supplier.contactName, order.supplier.phone, order.supplier.email].filter(Boolean).join(' · ') || 'No contact details'}</p>
          </div>
          <dl className="flex flex-col gap-3 border-t border-dark-3 pt-5">
            <div className="flex justify-between gap-4">
              <dt className="tag-mono text-on-dark-3">Expected</dt>
              <dd className="m-0 text-on-dark">{order.expectedDate ? formatDate(order.expectedDate) : 'Not set'}</dd>
            </div>
            {order.orderedAt && (
              <div className="flex justify-between gap-4">
                <dt className="tag-mono text-on-dark-3">Sent</dt>
                <dd className="m-0 text-on-dark">{formatDateTime(order.orderedAt)}</dd>
              </div>
            )}
            {order.receivedAt && (
              <div className="flex justify-between gap-4">
                <dt className="tag-mono text-on-dark-3">Received</dt>
                <dd className="m-0 text-right text-success-on-dark">
                  {formatDateTime(order.receivedAt)}
                  {order.receivedBy && <span className="block text-on-dark-2">by {order.receivedBy.name}</span>}
                </dd>
              </div>
            )}
            {order.cancelledAt && (
              <div className="flex justify-between gap-4">
                <dt className="tag-mono text-on-dark-3">Cancelled</dt>
                <dd className="m-0 text-danger-on-dark">{formatDateTime(order.cancelledAt)}</dd>
              </div>
            )}
          </dl>
        </aside>
      </div>

      {order.status === 'CANCELLED' && order.attachments.length === 0 ? (
        <div className="mt-12">
          <EmptyState message="This order was cancelled, so there is no paperwork to attach." />
        </div>
      ) : (
        <Attachments order={order} canDelete={isOwner} />
      )}
    </>
  );
}
