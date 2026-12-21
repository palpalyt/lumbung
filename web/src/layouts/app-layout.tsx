// The logged-in shell: a light sidebar with the navigation grouped by job (owner-only items are
// hidden for staff) and the page on the right. On phones the sidebar becomes a slide-in drawer.
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ComponentType } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../components/icon-tile';
import {
  BoxIcon,
  BuildingIcon,
  CartIcon,
  CloseIcon,
  HomeIcon,
  LayersIcon,
  LogOutIcon,
  MenuIcon,
  ReceiptIcon,
  SettingsIcon,
  TagIcon,
  TruckIcon,
  UsersIcon,
} from '../components/icons';
import { useAuth, useCurrentUser } from '../features/auth/auth-context';
import type { Role } from '../lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  roles?: Role[];
}

// Grouping the ten links by job (selling, inventory, buying) makes the list easy to scan.
const navGroups: { label?: string; items: NavItem[] }[] = [
  { items: [{ to: '/dashboard', label: 'Dashboard', icon: HomeIcon }] },
  {
    label: 'Sell',
    items: [
      { to: '/sales/new', label: 'New sale', icon: CartIcon },
      { to: '/sales', label: 'Sales', icon: ReceiptIcon },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { to: '/products', label: 'Products', icon: BoxIcon },
      { to: '/categories', label: 'Categories', icon: TagIcon, roles: ['OWNER'] },
      { to: '/stock', label: 'Stock', icon: LayersIcon },
    ],
  },
  {
    label: 'Buy',
    items: [
      { to: '/purchase-orders', label: 'Purchase orders', icon: TruckIcon },
      { to: '/suppliers', label: 'Suppliers', icon: BuildingIcon, roles: ['OWNER'] },
    ],
  },
  {
    label: 'Shop',
    items: [
      { to: '/team', label: 'Team', icon: UsersIcon, roles: ['OWNER'] },
      { to: '/settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

function Sidebar() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const groups = navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.roles || item.roles.includes(user.role)) }))
    .filter((group) => group.items.length > 0);

  return (
    // h-full + min-h-0 on the nav lets the link list scroll on short screens, so the last links
    // and the account box at the bottom are always reachable.
    <div className="flex h-full flex-col border-r border-line-soft bg-surface-2">
      <div className="px-4 pt-5 pb-4">
        <Logo />
        <p className="mt-1 truncate pl-[38px] text-[13px] text-ink-3">{user.businessName}</p>
      </div>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4">
        {groups.map((group, index) => (
          <div key={group.label ?? index} className="flex flex-col gap-0.5">
            {group.label && <p className="px-2.5 pb-1 tag-mono text-ink-3">{group.label}</p>}
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                // "/sales" must not light up while you're on "/sales/new".
                end={to === '/sales'}
                className={({ isActive }) =>
                  `group flex h-9 items-center gap-2.5 rounded-btn px-2.5 text-[14px] transition-colors duration-150 ${
                    isActive ? 'bg-bg font-medium text-ink shadow-[inset_0_0_0_1px_var(--color-line-soft)]' : 'text-ink-2 hover:bg-surface hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={isActive ? 'text-accent-strong' : 'text-ink-3 group-hover:text-ink-2'}>
                      <Icon size={17} />
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-2.5 border-t border-line-soft px-4 py-3">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-dark text-[13px] font-medium text-accent">
          {user.name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
          <p className="tag-mono text-ink-3">{user.role}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Log out"
          title="Log out"
          className="flex size-9 shrink-0 items-center justify-center rounded-btn text-ink-2 hover:bg-surface hover:text-ink"
        >
          <LogOutIcon size={17} />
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
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <Sidebar />
      </aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line-soft bg-surface-2 px-4 lg:hidden">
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
              className="absolute inset-0 bg-dark/40"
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
                className="absolute top-3 right-2 flex size-11 items-center justify-center rounded-btn text-ink-2"
              >
                <CloseIcon size={20} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-[1180px]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
