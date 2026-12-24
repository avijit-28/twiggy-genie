import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ShieldCheck, Star } from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import { VegMark } from '../components/VegMark';
import {
  apiFetch,
  type CartView,
  type OrderConfirmation,
  type RestaurantMatch,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { getFoodImage } from '../lib/foodImage';

function RevealOnScroll({
  children,
  delayMs = 0,
  className = '',
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.98]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function DiscoverySection({ initialQuery = '' }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);
  const [vegOnly, setVegOnly] = useState(false);
  const [under300, setUnder300] = useState(false);
  const [within30, setWithin30] = useState(false);
  const [rated4, setRated4] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [results, setResults] = useState<RestaurantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (vegOnly) params.set('veg', 'true');
      if (under300) params.set('max_price', '300');
      if (within30) params.set('max_eta', '30');
      if (rated4) params.set('min_rating', '4');
      if (openNow) params.set('open_now', 'true');
      params.set('limit', '24');

      try {
        const res = await apiFetch<{ restaurants: RestaurantMatch[] }>(
          `/api/restaurants?${params.toString()}`,
        );
        if (active) setResults(res.restaurants);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [query, vegOnly, under300, within30, rated4, openNow]);

  const filterButtons = [
    { label: 'Vegetarian', active: vegOnly, toggle: () => setVegOnly((v) => !v) },
    { label: 'Under ₹300', active: under300, toggle: () => setUnder300((v) => !v) },
    { label: 'Within 30 min', active: within30, toggle: () => setWithin30((v) => !v) },
    { label: 'Rated 4 and up', active: rated4, toggle: () => setRated4((v) => !v) },
    { label: 'Open now', active: openNow, toggle: () => setOpenNow((v) => !v) },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8 grid lg:grid-cols-[220px_1fr] gap-8 items-start">
      {/* Left Filters Sidebar (03-discovery.png) */}
      <aside className="space-y-3 lg:sticky lg:top-24">
        <h2 className="font-serif-brand text-xl text-[#1F1512]">Filters</h2>
        <div className="flex flex-wrap lg:flex-col gap-2">
          {filterButtons.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={f.toggle}
              className={`rounded-full px-4 py-2 text-xs font-medium text-left border transition-all active:scale-95 ${
                f.active
                  ? 'bg-[#F4600C] text-white border-[#F4600C] shadow-sm'
                  : 'bg-white text-[#1F1512] border-[#F0E3D8] hover:border-[#F4600C]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-[#75665F] pt-1">
          Your diet and allergy filters stay on.
        </p>
      </aside>

      {/* Restaurants Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-serif-brand text-2xl text-[#1F1512]">
            {query ? `Results for "${query}"` : 'Restaurants near you'}
          </h2>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by dish or restaurant..."
            className="sm:hidden w-full rounded-full border border-[#F0E3D8] bg-white px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-56 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse"
              />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            No restaurants matched your filters. Try turning off &quot;Under ₹300&quot; or &quot;Within 30 min&quot;.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map((r, idx) => {
              const prices = r.matching_dishes.map((d) => d.price);
              const minP = prices.length ? Math.min(...prices) : 0;
              const maxP = prices.length ? Math.max(...prices) : 0;
              return (
                <RevealOnScroll key={r.id} delayMs={Math.min(idx % 3, 2) * 70}>
                  <div
                    className={`rounded-2xl bg-white border border-[#F0E3D8] overflow-hidden shadow-sm flex flex-col h-full card-lift ${
                      !r.is_open ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="h-36 overflow-hidden bg-[#FFF8F1]">
                      <img
                        src={getFoodImage(r.name, r.cuisines[0])}
                        alt={r.name}
                        className={`h-full w-full object-cover transition-transform duration-300 hover:scale-105 ${!r.is_open ? 'grayscale' : ''}`}
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-sm text-[#1F1512]">{r.name}</h3>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F1512] shrink-0">
                            <Star className="h-3.5 w-3.5 fill-[#F4600C] text-[#F4600C]" />
                            {r.rating.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-xs text-[#75665F] mt-0.5">
                          {r.is_open
                            ? `${r.eta_min} min${prices.length ? `, ₹${minP} to ₹${maxP}` : ''}`
                            : 'Closed'}
                        </p>
                      </div>

                      {r.is_open && (
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-2.5 py-0.5 text-[11px] font-semibold">
                            <VegMark dietClass={r.matching_dishes[0]?.diet_class ?? 'veg'} />
                            <span>{r.cuisines[0] ?? 'Safe'}</span>
                          </span>
                          <Link
                            to={`/restaurants/${r.id}`}
                            className="rounded-full bg-[#F4600C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] transition-colors active:scale-95"
                          >
                            View menu
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function SearchPage() {
  const [searchParams] = useSearchParams();
  return (
    <Layout>
      <DiscoverySection initialQuery={searchParams.get('q') ?? ''} />
    </Layout>
  );
}

interface MenuResponse {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisines: string[];
    rating: number;
    is_open: boolean;
    opens_at: string;
    closes_at: string;
    eta_min: number;
  };
  dishes: Array<{
    id: string;
    name: string;
    price: number;
    diet_class: 'veg' | 'egg' | 'nonveg';
    jain: boolean;
    spice_level: number;
    allergens: string[];
    prep_min: number;
    eta_min: number;
    rating: number;
    allowed: boolean;
    reason: string | null;
  }>;
}

export function RestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const { setCart, profile } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      setLoading(true);
      try {
        const res = await apiFetch<MenuResponse>(`/api/restaurants/${id}/menu`);
        if (active) setMenu(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load menu');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  async function addDish(dishId: string) {
    setBusyId(dishId);
    setError(null);
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
      });
      setCart(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add dish');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Layout>
      <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8 grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-5">
          {loading ? (
            <div className="h-64 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
          ) : !menu ? (
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-sm text-red-700">
              {error ?? 'Restaurant not found.'}
            </div>
          ) : (
            <>
              <div className="h-40 sm:h-52 rounded-2xl overflow-hidden bg-[#1B1411]">
                <img
                  src={getFoodImage(menu.restaurant.name, menu.restaurant.cuisines[0])}
                  alt={menu.restaurant.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-serif-brand text-2xl text-[#1F1512]">
                    {menu.restaurant.name}
                  </h1>
                  <p className="text-xs text-[#75665F] mt-0.5 flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 fill-[#F4600C] text-[#F4600C]" />
                    <span className="font-semibold text-[#1F1512]">
                      {menu.restaurant.rating.toFixed(1)}
                    </span>
                    <span>
                      {menu.restaurant.eta_min} min · {menu.restaurant.opens_at}–{menu.restaurant.closes_at}
                    </span>
                  </p>
                </div>
                <span className="rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-3 py-1 text-xs font-semibold">
                  {menu.restaurant.is_open ? `${profile?.diet ?? 'Safe'} options` : 'Closed'}
                </span>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                {menu.dishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="rounded-2xl bg-white border border-[#F0E3D8] p-3 flex items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getFoodImage(dish.name, menu.restaurant.cuisines[0])}
                        alt={dish.name}
                        className="h-16 w-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VegMark dietClass={dish.diet_class} />
                          <span className="font-semibold text-xs text-[#1F1512] truncate">
                            {dish.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#75665F] mt-0.5 truncate">
                          {dish.spice_level >= 3 ? 'Spicy' : 'Mild'}
                          {dish.allergens.length > 0 && `, contains ${dish.allergens.join(', ')}`}
                        </div>
                        <div className="text-xs font-bold text-[#1F1512] mt-1">₹{dish.price}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!menu.restaurant.is_open || busyId === dish.id}
                      onClick={() => void addDish(dish.id)}
                      className="rounded-full bg-[#F4600C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-40 shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-[#75665F]">
                Dishes that conflict with your diet or allergies are hidden automatically.
              </p>
            </>
          )}
        </div>

        <aside className="lg:sticky lg:top-24">
          <CartPanel
            title="Your cart"
            ctaLabel="Review order"
            onCtaClick={() => navigate('/confirm')}
          />
        </aside>
      </div>
    </Layout>
  );
}

export function CartPage() {
  const { cart, setCart, profile } = useAuth();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function updateQty(dishId: string, quantity: number) {
    setBusyId(dishId);
    setError(null);
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity, mode: 'set' }),
      });
      setCart(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update cart');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 lg:px-8 py-8 grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-4">
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">Your cart</h1>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {!cart || cart.items.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
              Your cart is empty.{' '}
              <Link to="/search" className="text-[#F4600C] font-semibold underline">
                Browse restaurants
              </Link>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-4 space-y-3 shadow-sm">
                {cart.items.map((item) => (
                  <div key={item.dish_id} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getFoodImage(item.name)}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VegMark dietClass={item.diet_class} />
                          <span className="font-semibold text-sm truncate">{item.name}</span>
                        </div>
                        <div className="text-xs font-semibold mt-0.5">₹{item.price}</div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-2.5 rounded-full border border-[#F0E3D8] px-3 py-1 text-xs font-semibold">
                      <button
                        type="button"
                        disabled={busyId === item.dish_id}
                        onClick={() => void updateQty(item.dish_id, item.quantity - 1)}
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busyId === item.dish_id || item.quantity >= 20}
                        onClick={() => void updateQty(item.dish_id, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-[#1E8E4A]/10 border border-[#1E8E4A]/30 p-4 flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-[#1E8E4A] shrink-0" />
                <div className="text-xs">
                  <div className="font-semibold text-[#1F1512]">Checked for you</div>
                  <div className="text-[#75665F]">
                    {profile?.diet},{' '}
                    {profile?.allergens.length ? `no ${profile.allergens.join(', ')}, ` : ''}
                    {cart.total <= (profile?.budget ?? 500)
                      ? `within your ₹${profile?.budget} budget`
                      : `above your ₹${profile?.budget} budget`}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {cart && cart.items.length > 0 && (
          <aside className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-4">
            <h2 className="font-serif-brand text-xl">Bill</h2>
            <div className="text-xs text-[#75665F]">
              {cart.restaurant?.name}, {cart.eta_min} min
            </div>
            <div className="space-y-2 text-xs">
              {cart.items.map((i) => (
                <div key={i.dish_id} className="flex justify-between">
                  <span>
                    {i.name} × {i.quantity}
                  </span>
                  <span className="font-semibold">₹{i.line_total}</span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#F0E3D8] flex items-center justify-between">
              <span className="text-sm font-bold">Total</span>
              <span className="text-base font-bold text-[#F4600C]">₹{cart.total}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/confirm')}
              className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308]"
            >
              Review order
            </button>
          </aside>
        )}
      </div>
    </Layout>
  );
}

export function ConfirmPage() {
  const { profile, refreshCart } = useAuth();
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [highValueStep, setHighValueStep] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      try {
        const res = await apiFetch<{ confirmation: OrderConfirmation }>('/api/orders/preview', {
          method: 'POST',
        });
        if (active) setConfirmation(res.confirmation);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not preview order');
      }
    }
    void loadPreview();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!confirmation) return;
    const tick = () => {
      setCountdown(
        Math.max(
          0,
          Math.floor((new Date(confirmation.expires_at).getTime() - Date.now()) / 1000),
        ),
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [confirmation]);

  async function place() {
    if (!confirmation) return;
    if (confirmation.requires_high_value_confirm && !highValueStep) {
      setHighValueStep(true);
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const res = await apiFetch<{ order: { order_id: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          confirmation_id: confirmation.confirmation_id,
          confirm_high_value: confirmation.requires_high_value_confirm,
        }),
      });
      await refreshCart();
      navigate(`/orders/${res.order.order_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order');
    } finally {
      setPlacing(false);
    }
  }

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 lg:px-8 py-8 grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-4">
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">Confirm your order</h1>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {confirmation ? (
            <>
              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 space-y-2.5 text-xs shadow-sm">
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#1E8E4A]" />
                  <span className="capitalize">{profile?.diet} dishes only</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#1E8E4A]" />
                  <span>
                    {profile?.allergens.length
                      ? `No ${profile.allergens.join(', ')} listed`
                      : 'Allergen checks passed'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#1E8E4A]" />
                  <span>Arrives in about {confirmation.eta_min} minutes</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#1E8E4A]" />
                  <span>
                    {confirmation.total <= (profile?.budget ?? 500)
                      ? `Within your ₹${profile?.budget} budget`
                      : `Above your ₹${profile?.budget} budget`}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm">
                <div className="text-xs font-semibold text-[#1F1512]">Deliver to</div>
                <div className="text-xs text-[#75665F] mt-1">{confirmation.address}</div>
              </div>
            </>
          ) : (
            !error && (
              <div className="h-40 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
            )
          )}
        </div>

        {confirmation && (
          <aside className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-4">
            <h2 className="font-serif-brand text-xl">Order summary</h2>
            <ul className="space-y-2.5">
              {confirmation.items.map((item) => (
                <li key={item.dish_id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={getFoodImage(item.name)}
                      alt={item.name}
                      className="h-10 w-10 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="text-xs text-[#75665F]">₹{item.price}</div>
                    </div>
                  </div>
                  <span className="text-xs text-[#75665F]">× {item.quantity}</span>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-[#F0E3D8] flex items-center justify-between">
              <span className="text-sm font-bold">Total</span>
              <span className="text-base font-bold text-[#F4600C]">₹{confirmation.total}</span>
            </div>

            <div className="text-[11px] text-[#75665F]">
              This preview expires in{' '}
              <span className="font-semibold text-[#F4600C]">
                {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}
              </span>
            </div>

            {highValueStep && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                High-value order (&gt; ₹2,000). Click again to confirm placing ₹{confirmation.total}.
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={placing || countdown === 0}
                onClick={() => void place()}
                className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
              >
                {placing
                  ? 'Placing...'
                  : highValueStep
                    ? `Confirm & Place ₹${confirmation.total}`
                    : `Place order ₹${confirmation.total}`}
              </button>
              <Link
                to="/cart"
                className="block w-full text-center rounded-full border border-[#F4600C] py-2.5 text-sm font-semibold text-[#F4600C] hover:bg-[#FFF8F1]"
              >
                Change order
              </Link>
            </div>
          </aside>
        )}
      </div>
    </Layout>
  );
}
