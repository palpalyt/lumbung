// Shop settings (owner edits, staff only read) and the logged-in user's own account details.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Tag } from '../components/badge';
import { Button } from '../components/button';
import { Field, FormError, Input } from '../components/field';
import { PageHeader } from '../components/page-header';
import { Skeleton } from '../components/skeleton';
import { useToast } from '../components/toast';
import { useAuth, useCurrentUser } from '../features/auth/auth-context';
import { nameSchema } from '../features/auth/auth-schemas';
import { api } from '../lib/api';
import type { Business } from '../lib/types';
import { useShake } from '../lib/use-shake';

const schema = z.object({
  name: nameSchema,
  address: z.string().trim().max(200, 'At most 200 characters'),
  phone: z.string().trim().max(30, 'At most 30 characters'),
});
type FormValues = z.infer<typeof schema>;

function BusinessForm({ business, readOnly }: { business: Business; readOnly: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { updateUser } = useAuth();
  const [saved, setSaved] = useState(false);
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: business.name, address: business.address ?? '', phone: business.phone ?? '' },
  });

  const save = useMutation({
    mutationFn: (values: FormValues) => api<Business>('/business', { method: 'PATCH', body: values }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['business'], updated);
      updateUser({ businessName: updated.name });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
      toast('Shop details saved');
    },
    onError: shake,
  });

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit((v) => save.mutate(v), shake)} className="flex flex-col gap-5">
      <FormError message={save.error?.message} />
      <fieldset disabled={readOnly} className="flex flex-col gap-5">
        <Field label="Shop name" htmlFor="name" error={formState.errors.name?.message}>
          <Input id="name" invalid={!!formState.errors.name} {...register('name')} />
        </Field>
        <Field label="Address" htmlFor="address" error={formState.errors.address?.message} hint="Printed on purchase orders.">
          <Input id="address" invalid={!!formState.errors.address} {...register('address')} />
        </Field>
        <Field label="Phone" htmlFor="phone" error={formState.errors.phone?.message}>
          <Input id="phone" type="tel" invalid={!!formState.errors.phone} {...register('phone')} />
        </Field>
      </fieldset>
      {!readOnly && (
        <Button type="submit" pending={save.isPending} success={saved} className="w-fit">
          Save changes
        </Button>
      )}
    </form>
  );
}

export function SettingsPage() {
  const user = useCurrentUser();
  const business = useQuery({ queryKey: ['business'], queryFn: () => api<Business>('/business') });
  const isOwner = user.role === 'OWNER';

  return (
    <>
      <PageHeader title="Settings" description={isOwner ? 'Your shop’s details and your account.' : 'Only the owner can change shop details.'} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-section bg-surface p-6 sm:p-8">
          <h2 className="mb-6 text-heading">Shop</h2>
          {business.data ? (
            <BusinessForm business={business.data} readOnly={!isOwner} />
          ) : (
            <div className="flex flex-col gap-5">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          )}
        </section>
        <section className="h-fit rounded-section bg-dark p-6 text-on-dark-2 sm:p-8">
          <h2 className="mb-6 text-heading text-on-dark">Your account</h2>
          <dl className="flex flex-col gap-4">
            <div>
              <dt className="tag-mono text-on-dark-3">Name</dt>
              <dd className="m-0 text-on-dark">{user.name}</dd>
            </div>
            <div>
              <dt className="tag-mono text-on-dark-3">Email</dt>
              <dd className="m-0 text-on-dark">{user.email}</dd>
            </div>
            <div>
              <dt className="mb-1 tag-mono text-on-dark-3">Role</dt>
              <dd className="m-0">
                <Tag className="bg-dark-2">{user.role}</Tag>
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}
