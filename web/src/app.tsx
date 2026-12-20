// Root component: the data-fetching cache, global motion settings and the route table.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { LandingPage } from './pages/landing-page';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

const router = createBrowserRouter([{ path: '/', element: <LandingPage /> }]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* "user" turns animations off when the OS asks for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
