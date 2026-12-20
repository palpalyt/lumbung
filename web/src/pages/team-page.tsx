// Owner-only team page: invite staff by email, see pending invites, deactivate or reactivate staff.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { StatusBadge, Tag } from '../components/badge';
import { Button } from '../components/button';
import { DataList } from '../components/data-list';
import { Dialog } from '../components/dialog';
import { EmptyState } from '../components/empty-state';
import { Field, FormError, Input } from '../components/field';
import { PageHeader } from '../components/page-header';
import { SkeletonRows } from '../components/skeleton';
import { useToast } from '../components/toast';
import { useCurrentUser } from '../features/auth/auth-context';
import { emailSchema } from '../features/auth/auth-schemas';
import { api } from '../lib/api';
import { formatDate, formatDateTime } from '../lib/format';
import type { Paginated, PendingInvite, TeamMember } from '../lib/types';
import { useShake } from '../lib/use-shake';

const inviteSchema = z.object({ email: emailSchema });

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState, reset } = useForm<{ email: string }>({ resolver: zodResolver(inviteSchema) });

  const invite = useMutation({
    mutationFn: (values: { email: string }) => api('/users/invite', { method: 'POST', body: values }),
    onSuccess: (_data, values) => {
      void queryClient.invalidateQueries({ queryKey: ['invites'] });
      toast(`Invite sent to ${values.email}`);
      reset();
      onClose();
    },
    onError: shake,
  });

  return (
    <Dialog open={open} onClose={onClose} title="Invite staff">
      <p>They’ll get an email with a link to set their password. The link works for 48 hours.</p>
      <form ref={formRef} noValidate onSubmit={handleSubmit((v) => invite.mutate(v), shake)} className="flex flex-col gap-5">
        <FormError message={invite.error?.message} />
        <Field label="Email" htmlFor="invite-email" error={formState.errors.email?.message}>
          <Input id="invite-email" type="email" autoFocus invalid={!!formState.errors.email} {...register('email')} />
        </Field>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" pending={invite.isPending} pendingLabel="Sending…">
            Send invite
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function TeamPage() {
  const me = useCurrentUser();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);

  const members = useQuery({ queryKey: ['team'], queryFn: () => api<Paginated<TeamMember>>('/users', { query: { limit: 100 } }) });
  const invites = useQuery({
    queryKey: ['invites'],
    queryFn: () => api<Paginated<PendingInvite>>('/users/invites', { query: { limit: 100 } }),
  });

  const setActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api<TeamMember>(`/users/${id}/active`, { method: 'PATCH', body: { isActive } }),
    onSuccess: (member) => {
      void queryClient.invalidateQueries({ queryKey: ['team'] });
      toast(member.isActive ? `${member.name} can log in again` : `${member.name} is deactivated and logged out`);
    },
    onError: (error) => toast(error.message, 'error'),
  });

  const staffCount = members.data?.data.filter((m) => m.role === 'STAFF').length ?? 0;

  return (
    <>
      <PageHeader
        title="Team"
        description="Staff can record sales and receive deliveries. They never see cost prices or profit."
        actions={<Button onClick={() => setInviteOpen(true)}>Invite staff</Button>}
      />
      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />

      {members.isPending ? (
        <SkeletonRows rows={3} />
      ) : members.isError ? (
        <EmptyState message={members.error.message} />
      ) : (
        <DataList
          rows={members.data.data}
          rowKey={(m) => m.id}
          columns={[
            {
              header: 'Name',
              cell: (m) => (
                <div>
                  <p className="text-ink">{m.name}</p>
                  <p className="text-[14px] text-ink-3">{m.email}</p>
                </div>
              ),
            },
            { header: 'Role', cell: (m) => <Tag>{m.role}</Tag> },
            {
              header: 'Status',
              cell: (m) => <StatusBadge tone={m.isActive ? 'success' : 'danger'}>{m.isActive ? 'Active' : 'Deactivated'}</StatusBadge>,
            },
            { header: 'Joined', cell: (m) => formatDate(m.createdAt), hideOnMobile: true },
            {
              header: 'Access',
              align: 'right',
              cell: (m) =>
                m.id === me.id ? (
                  <span className="text-ink-3">You</span>
                ) : (
                  <Button
                    size="sm"
                    variant={m.isActive ? 'danger' : 'secondary'}
                    pending={setActive.isPending && setActive.variables?.id === m.id}
                    pendingLabel="…"
                    onClick={() => setActive.mutate({ id: m.id, isActive: !m.isActive })}
                  >
                    {m.isActive ? 'Deactivate' : 'Reactivate'}
                  </Button>
                ),
            },
          ]}
        />
      )}

      {members.data && staffCount === 0 && (
        <div className="mt-6">
          <EmptyState
            message="No staff yet. Invite the first person who works the counter with you."
            action={
              <Button variant="secondary" onClick={() => setInviteOpen(true)}>
                Invite staff
              </Button>
            }
          />
        </div>
      )}

      <section className="mt-12">
        <h2 className="mb-4 text-heading">Pending invites</h2>
        {invites.isPending ? (
          <SkeletonRows rows={1} />
        ) : invites.data && invites.data.data.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {invites.data.data.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-surface px-4 py-3">
                <span className="text-ink">{invite.email}</span>
                <span className="text-[14px] text-ink-3">Expires {formatDateTime(invite.expiresAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3">No open invites. Accepted invites move into the team list above.</p>
        )}
      </section>
    </>
  );
}
