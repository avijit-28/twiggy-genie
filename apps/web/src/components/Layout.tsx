import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Package,
  Search,
  ShoppingCart,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../lib/auth';

function GenieIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      {/* Topknot */}
      <path d="M31 12c-1.5-4.5 1-8.5 5-9.5-1.5 2.5-1 5 2 6.5-2.5 1-4.5 2.2-7 3z" />
      {/* Head & Ears */}
      <ellipse cx="30" cy="18" rx="5.5" ry="6.2" />
      {/* Shoulders & Crossed Arms */}
      <path d="M18 30c0-5 5.5-8 12-8s12 3 12 8c0 3.2-2.8 5.2-6.5 5.5-4.5-3.2-9-3.5-13.5-2 3.8 1.4 7.5 3.2 10.5 5.2-6.5 1.2-14.5-1.5-14.5-8.7z" />
      {/* Torso & Swirling Genie Tail */}
      <path d="M22 36.5c3.5 1 7.8 1.2 11.8.4 1.8-.4 3.5-1.1 4.7-2.2-1.2 6.8-4.5 12.3-1 16.5 2.6 3.1 7.2 4.3 11.5 6.8 2 1.2 3 3.2 2.2 5-1-2.5-3.2-3.4-6.2-3.8-8.2-1-17.8-4.2-21.5-11.5-1.8-3.6-1.9-7.6-1.5-11.2z" />
    </svg>
  );
}

const TOP_NAV = [
  { to: '/', label: 'Home' },
  { to: '/genie', label: 'Genie' },
  { to: '/orders', label: 'Orders' },
  { to: '/profile', label: 'Profile' },
  { to: '/connect', label: 'Connect' },
];

const MOBILE_TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/genie', label: 'Genie', icon: GenieIcon },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/profile', label: 'Profile', icon: User },
];

export function BrandWordmark({ stacked = false }: { stacked?: boolean }) {
  if (stacked) {
    return (
      <span className="font-serif-brand inline-flex flex-col leading-none text-2xl">
        <span className="text-[#1F1512]">Twiggy</span>
        <span className="text-[#F4600C] text-lg">Genie</span>
      </span>
    );
  }
  return (
    <span className="font-serif-brand text-lg sm:text-xl tracking-tight whitespace-nowrap">
      <span className="text-[#1F1512]">Twiggy </span>
      <span className="text-[#F4600C]">Genie</span>
    </span>
  );
}

export function Layout({
  children,
  minimal = false,
}: {
  children: React.ReactNode;
  minimal?: boolean;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, cart, walletBalance, refreshWallet } = useAuth();
  const [navSearch, setNavSearch] = useState('');
  const cartCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  useEffect(() => {
    if (!minimal && user) {
      void refreshWallet();
    }
  }, [minimal, user, pathname, refreshWallet]);

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = navSearch.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8F1] text-[#1F1512] overflow-x-clip">
      {/* Top Header Bar (matches design/web) */}
      <header
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 250, 245, 0.72) 0%, rgba(242, 232, 224, 0.56) 50%, rgba(255, 248, 241, 0.68) 100%)',
          backdropFilter: 'blur(18px) saturate(160%)',
          WebkitBackdropFilter: 'blur(18px) saturate(160%)',
          boxShadow:
            '0 4px 24px rgba(25, 18, 13, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.75)',
        }}
        className="sticky top-0 z-30 border-b border-white/60"
      >
        <div className="max-w-[1280px] mx-auto px-3 sm:px-4 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-4 sm:gap-8 min-w-0">
            <Link to="/" className="shrink-0 focus:outline-none">
              <BrandWordmark />
            </Link>

            {!minimal && (
              <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6 h-16">
                {TOP_NAV.map((item) => {
                  const active =
                    item.to === '/'
                      ? pathname === '/'
                      : pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`relative h-full inline-flex items-center text-sm font-medium transition-all duration-200 ${
                        active
                          ? 'text-[#F4600C] font-semibold'
                          : 'text-[#75665F] hover:text-[#1F1512] hover:-translate-y-0.5'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#F4600C] rounded-full" />
                      )}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          {!minimal && (
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <form onSubmit={onSearchSubmit} className="hidden sm:block relative w-64 lg:w-72">
                <Search className="h-4 w-4 text-[#75665F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search dishes or restaurants"
                  className="w-full rounded-full border border-[#F0E3D8] bg-white pl-9 pr-4 py-2 text-xs text-[#1F1512] placeholder:text-[#75665F] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                />
              </form>

              <Link
                to="/search"
                aria-label="Search restaurants"
                className="sm:hidden inline-flex h-8 w-8 items-center justify-center rounded-full text-[#1F1512] hover:bg-[#F0E3D8]/50 transition-colors"
              >
                <Search className="h-4 w-4" />
              </Link>

              {user && walletBalance !== null && (
                <Link
                  to="/profile"
                  aria-label={`Twiggy Wallet balance ₹${walletBalance}`}
                  title="Twiggy Wallet"
                  className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-[#F0E3D8] bg-white px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#1F1512] hover:border-[#F4600C] hover:text-[#F4600C] transition-colors shrink-0"
                >
                  <Wallet className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#F4600C]" />
                  <span>₹{walletBalance}</span>
                </Link>
              )}

              <Link
                id="nav-cart-link"
                to="/cart"
                aria-label="Cart"
                className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-[#F4600C] hover:bg-[#F4600C]/10 transition-colors"
              >
                <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-[#F4600C] text-white text-[10px] font-bold flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main
        key={pathname}
        className={`flex-1 ${pathname === '/genie' ? 'pb-16 md:pb-0' : 'pb-24 md:pb-10'} animate-page-enter`}
      >
        {children}
      </main>

      {/* Mobile Bottom Tabs */}
      {!minimal && (
        <nav
          aria-label="Bottom tabs"
          className="fixed bottom-0 inset-x-0 z-30 flex md:hidden border-t border-[#F0E3D8] bg-white"
        >
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.to === '/' ? pathname === '/' : pathname.startsWith(tab.to);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`flex-1 flex flex-col items-center justify-center py-2 text-xs font-medium ${
                  active ? 'text-[#F4600C]' : 'text-[#75665F]'
                }`}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
