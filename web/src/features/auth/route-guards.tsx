// Route wrappers. These only shape the UI; the real access rules are enforced by the API,
// which answers 401/403 no matter what the browser shows.
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { Skeleton } from '../../components/skeleton';
import { ForbiddenPage } from '../../pages/error-pages';
import { useAuth } from './auth-context';

function FullPageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="grid min-h-dvh lg:grid-cols-[264px_1fr]">
      <div className="hidden bg-dark lg:block" />
      <div className="flex flex-col gap-6 p-12">
        <Skeleton className="h-14 w-1/3" />
        <Skeleton className="h-40 w-full rounded-section" />
        <Skeleton className="h-64 w-full rounded-section" />
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') return <FullPageSkeleton />;
  if (state.status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Login and register make no sense when you're already logged in. */
export function PublicOnly() {
  const { state } = useAuth();
  if (state.status === 'loading') return null;
  if (state.status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

export function OwnerOnly({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status === 'authenticated' && state.user.role !== 'OWNER') return <ForbiddenPage />;
  return children;
}
