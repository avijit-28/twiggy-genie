import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  KeyRound,
  LogOut,
  Package,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../lib/auth';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/genie', label: 'Genie', icon: Sparkles },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/connect', label: 'MCP', icon: KeyRound },
];

const MOBILE_TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/genie', label: 'Genie', icon: Sparkles },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/profile', label: 'Profile', icon: User },
];

export function Layout({
  children,
  dark = false,
  rightPanel,
}: {
  children: React.ReactNode;
  dark?: boolean;
  rightPanel?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const { user, profile, cart, logout } = useAuth();
  const cartCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <div
      className={`min-h-screen flex flex-col lg:flex-row ${
        dark ? 'bg-[#1B1411] text-[#FFF8F1]' : 'bg-[#FFF8F1] text-[#1F1512]'
      }`}
    >
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-60 lg:flex-col lg:justify-between lg:border-r lg:p-5 shrink-0 ${
          dark ? 'border-[#2E2522] bg-[#1B1411]' : 'border-[#F0E3D8] bg-white'
        }`}
      >
        <div>
          <Link to="/" className="flex items-center gap-2 mb-8">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4600C] text-white font-serif-brand text-lg">
              T
            </span>
            <span className="font-serif-brand text-xl tracking-tight">Twiggy Genie</span>
          </Link>

          <nav aria-label="Main navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#F4600C] ${
                    active
                      ? 'bg-[#F4600C] text-white'
                      : dark
                        ? 'text-[#E7D8CD] hover:bg-[#2E2522]'
                        : 'text-[#1F1512] hover:bg-[#FFF8F1]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.to === '/genie' && cartCount > 0 && (
                    <span className="ml-auto rounded-full bg-[#1E8E4A] px-2 py-0.5 text-xs font-semibold text-white">
                      {cartCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#F0E3D8]/20">
          {profile && (
            <div
              className={`rounded-xl p-3 text-xs ${
                dark ? 'bg-[#2E2522] text-[#E7D8CD]' : 'bg-[#FFF8F1] text-[#75665F]'
              }`}
            >
              <div className="font-semibold text-sm truncate">{user?.name}</div>
              <div className="mt-0.5 capitalize">
                {profile.diet} · {profile.city} · ₹{profile.budget}
              </div>
              {profile.allergens.length > 0 && (
                <div className="mt-1 text-[#F4600C] font-medium">
                  No {profile.allergens.join(', ')}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className={`w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#F4600C] ${
              dark
                ? 'text-[#E7D8CD] hover:bg-[#2E2522]'
                : 'text-[#75665F] hover:bg-[#FFF8F1]'
            }`}
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header
        className={`flex lg:hidden items-center justify-between px-4 py-3 border-b ${
          dark ? 'border-[#2E2522] bg-[#1B1411]' : 'border-[#F0E3D8] bg-white'
        }`}
      >
        <Link to="/" className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#F4600C] text-white font-serif-brand text-base">
            T
          </span>
          <span className="font-serif-brand text-lg">Twiggy Genie</span>
        </Link>
        <div className="flex items-center gap-2 text-xs">
          {profile && (
            <span className="rounded-full bg-[#1E8E4A]/15 text-[#1E8E4A] px-2.5 py-1 font-semibold capitalize">
              {profile.diet} · {profile.city}
            </span>
          )}
          <Link
            to="/connect"
            className="rounded-full border border-[#F0E3D8]/40 px-2.5 py-1 font-medium"
          >
            MCP
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-0 flex flex-col">{children}</main>

      {/* Optional Desktop Right Panel (360px live cart on /genie) */}
      {rightPanel && (
        <aside className="hidden lg:block lg:w-[360px] shrink-0 border-l border-[#2E2522] bg-[#FFF8F1] text-[#1F1512]">
          {rightPanel}
        </aside>
      )}

      {/* Mobile Bottom Tabs */}
      <nav
        aria-label="Bottom tabs"
        className={`fixed bottom-0 inset-x-0 z-30 flex lg:hidden border-t ${
          dark ? 'border-[#2E2522] bg-[#1B1411]' : 'border-[#F0E3D8] bg-white'
        }`}
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.to === '/' ? pathname === '/' : pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`flex-1 flex flex-col items-center justify-center py-2.5 text-xs font-medium ${
                active
                  ? 'text-[#F4600C]'
                  : dark
                    ? 'text-[#E7D8CD]/75'
                    : 'text-[#75665F]'
              }`}
            >
              <Icon className="h-5 w-5 mb-0.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
