// The logged-in shell: a dark sidebar with the navigation (owner-only items hidden for staff)
// and the page on the right. On phones the sidebar becomes a slide-in drawer behind a menu button.
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../components/icon-tile';
import { CloseIcon, MenuIcon } from '../components/icons';
import { useAuth, useCurrentUser } from '../features/auth/auth-context';
import type { Role } from '../lib/types';

const navItems: { to: string; label: string; roles?: Role[] }[] = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/sales/new', label: 'New sale' },
  { to: '/sales', label: 'Sales' },
  { to: '/products', label: 'Products' },
  { to: '/categories', label: 'Categories', roles: ['OWNER'] },
  { to: '/stock', label: 'Stock' },
  { to: '/purchase-orders', label: 'Purchase orders' },
  { to: '/suppliers', label: 'Suppliers', roles: ['OWNER'] },
  { to: '/team', label: 'Team', roles: ['OWNER'] },
  { to: '/settings', label: 'Settings' },
];

function Sidebar() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const items = navItems.filter((item) => !item.roles || item.roles.includes(user.role));

  return (
    <div className="flex h-full flex-col gap-8 bg-dark p-4">
      <div className="px-2 pt-2">
        <Logo onDark />
        <p className="mt-3 truncate text-on-dark-2">{user.businessName}</p>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            // "/sales" must not light up while you're on "/sales/new".
            end={item.to === '/sales'}
            className={({ isActive }) =>
              `flex min-h-11 items-center rounded-btn px-4 label-mono transition-colors duration-150 ${
                isActive ? 'bg-accent text-ink' : 'text-on-dark-2 hover:bg-dark-2 hover:text-on-dark'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="flex flex-col gap-3 rounded-card bg-dark-2 p-4">
        <div className="min-w-0">
          <p className="truncate text-on-dark">{user.name}</p>
          <p className="tag-mono text-accent-strong">{user.role}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="flex min-h-11 items-center justify-center rounded-btn bg-dark-3 label-mono text-pill-on-dark hover:bg-dark"
        >
          Log out
        </button>
      </div>
    </div>
  );
}

export function AppLayout() {
  const location = useLocation();
  // The drawer remembers the page it was opened on, so it closes by itself after navigating.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const menuOpen = openedOn === location.pathname;
  const setMenuOpen = (open: boolean) => setOpenedOn(open ? location.pathname : null);

  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <Sidebar />
      </aside>

      <div className="sticky top-0 z-30 flex items-center justify-between bg-surface-2 px-4 py-2 lg:hidden">
        <Logo />
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="flex size-11 items-center justify-center rounded-btn text-ink"
        >
          <MenuIcon size={22} />
        </button>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-dark/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
            />
            <motion.div
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw]"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              <Sidebar />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="absolute top-4 right-3 flex size-11 items-center justify-center rounded-btn text-on-dark"
              >
                <CloseIcon size={22} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
