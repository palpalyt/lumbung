// Log in with email and password. After success, go back to the page that asked for login.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '../../components/button';
import { Field, FormError, Input } from '../../components/field';
import { useAuth } from '../../features/auth/auth-context';
import { emailSchema } from '../../features/auth/auth-schemas';
import { AuthLayout } from '../../layouts/auth-layout';
import { api } from '../../lib/api';
import type { Session } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const schema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const loginMutation = useMutation({
    mutationFn: (values: FormValues) => api<Session>('/auth/login', { method: 'POST', body: values }),
    onSuccess: (session) => {
      startSession(session);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/dashboard', { replace: true });
    },
    onError: shake,
  });

  return (
    <AuthLayout title="Log in" intro="Welcome to the shop’s back office. Owners and staff use the same login.">
      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit((values) => loginMutation.mutate(values), shake)}
        className="flex flex-col gap-5"
      >
        <FormError message={loginMutation.error?.message} />
        <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" invalid={!!formState.errors.email} {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            invalid={!!formState.errors.password}
            {...register('password')}
          />
        </Field>
        <Button type="submit" pending={loginMutation.isPending} pendingLabel="Logging in…" className="mt-2 w-full">
          Log in
        </Button>
      </form>
      <p className="mt-6 text-ink-2">
        New here?{' '}
        <Link to="/register" className="border-b border-ink-3 text-ink hover:border-ink">
          Register your shop
        </Link>
      </p>
      <div className="mt-10 rounded-card bg-surface p-4 text-[14px]">
        <p className="tag-mono text-ink-3">Demo accounts · password Lumbung123</p>
        <p className="mt-2">Owner: owner@sumberrejeki.id</p>
        <p>Staff: rina@sumberrejeki.id</p>
      </div>
    </AuthLayout>
  );
}
