// Where the invite email's link lands. Shows which shop invited you, then you set a name and password.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button, buttonClass } from '../../components/button';
import { Field, FormError, Input } from '../../components/field';
import { Skeleton } from '../../components/skeleton';
import { useAuth } from '../../features/auth/auth-context';
import { nameSchema, passwordSchema } from '../../features/auth/auth-schemas';
import { AuthLayout } from '../../layouts/auth-layout';
import { api } from '../../lib/api';
import type { Session } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const schema = z.object({ name: nameSchema, password: passwordSchema });
type FormValues = z.infer<typeof schema>;

export function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api<{ email: string; businessName: string }>(`/auth/invites/${encodeURIComponent(token)}`),
    enabled: token !== '',
    retry: false,
  });

  const acceptMutation = useMutation({
    mutationFn: (values: FormValues) => api<Session>('/auth/accept-invite', { method: 'POST', body: { ...values, token } }),
    onSuccess: (session) => {
      startSession(session);
      navigate('/dashboard', { replace: true });
    },
    onError: shake,
  });

  if (!token || invite.isError) {
    return (
      <AuthLayout title="This invite can’t be used" intro="The link is incomplete, was already used, or is older than 48 hours.">
        <p className="mb-6">Ask the shop owner to send you a new invite from their Team page.</p>
        <Link to="/login" className={buttonClass('secondary')}>
          Go to login
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Join the team"
      intro={
        invite.data ? (
          <>
            <strong className="font-medium text-ink">{invite.data.businessName}</strong> invited{' '}
            <strong className="font-medium text-ink">{invite.data.email}</strong>. Choose your name and a password.
          </>
        ) : (
          <Skeleton className="h-5 w-3/4" />
        )
      }
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit((values) => acceptMutation.mutate(values), shake)}
        className="flex flex-col gap-5"
      >
        <FormError message={acceptMutation.error?.message} />
        <Field label="Your name" htmlFor="name" error={formState.errors.name?.message}>
          <Input id="name" autoComplete="name" invalid={!!formState.errors.name} {...register('name')} />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={formState.errors.password?.message}
          hint="At least 8 characters, with a letter and a number."
        >
          <Input id="password" type="password" autoComplete="new-password" invalid={!!formState.errors.password} {...register('password')} />
        </Field>
        <Button type="submit" pending={acceptMutation.isPending} disabled={!invite.data} className="mt-2 w-full">
          Join {invite.data?.businessName ?? 'the shop'}
        </Button>
      </form>
    </AuthLayout>
  );
}
