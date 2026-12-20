// Root component: the data-fetching cache, auth state, toasts, global motion settings and the
// route table. Owner-only pages are wrapped in OwnerOnly (the API enforces the same rule).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router';
import { ToastProvider } from './components/toast';
import { AuthProvider } from './features/auth/auth-context';
import { OwnerOnly, PublicOnly, RequireAuth } from './features/auth/route-guards';
import { AppLayout } from './layouts/app-layout';
import { AcceptInvitePage } from './pages/auth/accept-invite-page';
import { LoginPage } from './pages/auth/login-page';
import { RegisterPage } from './pages/auth/register-page';
import { CategoriesPage } from './pages/categories-page';
import { DashboardPage } from './pages/dashboard-page';
import { NotFoundPage } from './pages/error-pages';
import { LandingPage } from './pages/landing-page';
import { ProductDetailPage } from './pages/products/product-detail-page';
import { ProductFormPage } from './pages/products/product-form-page';
import { ProductsPage } from './pages/products/products-page';
import { PurchaseOrderDetailPage } from './pages/purchase-orders/purchase-order-detail-page';
import { PurchaseOrderFormPage } from './pages/purchase-orders/purchase-order-form-page';
import { PurchaseOrdersPage } from './pages/purchase-orders/purchase-orders-page';
import { NewSalePage } from './pages/sales/new-sale-page';
import { SaleDetailPage } from './pages/sales/sale-detail-page';
import { SalesPage } from './pages/sales/sales-page';
import { SettingsPage } from './pages/settings-page';
import { AdjustStockPage } from './pages/stock/adjust-stock-page';
import { StockPage } from './pages/stock/stock-page';
import { SuppliersPage } from './pages/suppliers-page';
import { TeamPage } from './pages/team-page';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

function Providers() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    </AuthProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <Providers />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/accept-invite', element: <AcceptInvitePage /> },
      {
        element: <PublicOnly />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: '/dashboard', element: <DashboardPage /> },
              { path: '/products', element: <ProductsPage /> },
              { path: '/products/new', element: <OwnerOnly><ProductFormPage /></OwnerOnly> },
              { path: '/products/:id', element: <ProductDetailPage /> },
              { path: '/products/:id/edit', element: <OwnerOnly><ProductFormPage /></OwnerOnly> },
              { path: '/sales', element: <SalesPage /> },
              { path: '/sales/new', element: <NewSalePage /> },
              { path: '/sales/:id', element: <SaleDetailPage /> },
              { path: '/stock', element: <StockPage /> },
              { path: '/stock/adjust', element: <OwnerOnly><AdjustStockPage /></OwnerOnly> },
              { path: '/purchase-orders', element: <PurchaseOrdersPage /> },
              { path: '/purchase-orders/new', element: <OwnerOnly><PurchaseOrderFormPage /></OwnerOnly> },
              { path: '/purchase-orders/:id', element: <PurchaseOrderDetailPage /> },
              { path: '/purchase-orders/:id/edit', element: <OwnerOnly><PurchaseOrderFormPage /></OwnerOnly> },
              { path: '/suppliers', element: <OwnerOnly><SuppliersPage /></OwnerOnly> },
              { path: '/categories', element: <OwnerOnly><CategoriesPage /></OwnerOnly> },
              { path: '/team', element: <OwnerOnly><TeamPage /></OwnerOnly> },
              { path: '/settings', element: <SettingsPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]);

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
