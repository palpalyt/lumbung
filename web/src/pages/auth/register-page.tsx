// Register a new shop: creates the business and its owner account in one step.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '../../components/button';
import { Field, FormError, Input } from '../../components/field';
import { useAuth } from '../../features/auth/auth-context';
import { emailSchema, nameSchema, passwordSchema } from '../../features/auth/auth-schemas';
import { AuthLayout } from '../../layouts/auth-layout';
import { api } from '../../lib/api';
import type { Session } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const schema = z.object({ businessName: nameSchema, name: nameSchema, email: emailSchema, password: passwordSchema });
type FormValues = z.infer<typeof schema>;

export function RegisterPage() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const errors = formState.errors;

  const registerMutation = useMutation({
    mutationFn: (values: FormValues) => api<Session>('/auth/register', { method: 'POST', body: values }),
    onSuccess: (session) => {
      startSession(session);
      navigate('/dashboard', { replace: true });
    },
    onError: shake,
  });

  return (
    <AuthLayout title="Register your shop" intro="You’ll be the owner. You can invite your staff from the Team page afterwards.">
      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit((values) => registerMutation.mutate(values), shake)}
        className="flex flex-col gap-5"
      >
        <FormError message={registerMutation.error?.message} />
        <Field label="Shop name" htmlFor="businessName" error={errors.businessName?.message}>
          <Input id="businessName" placeholder="Toko Sumber Rejeki" invalid={!!errors.businessName} {...register('businessName')} />
        </Field>
        <Field label="Your name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" invalid={!!errors.name} {...register('name')} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" invalid={!!errors.email} {...register('email')} />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint="At least 8 characters, with a letter and a number."
        >
          <Input id="password" type="password" autoComplete="new-password" invalid={!!errors.password} {...register('password')} />
        </Field>
        <Button type="submit" pending={registerMutation.isPending} pendingLabel="Creating your shop…" className="mt-2 w-full">
          Create my shop
        </Button>
      </form>
      <p className="mt-6 text-ink-2">
        Already registered?{' '}
        <Link to="/login" className="border-b border-ink-3 text-ink hover:border-ink">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
