import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ShieldCheck, Star } from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { VegMark } from '../components/VegMark';
import {
  apiFetch,
  type CartView,
  type OrderConfirmation,
  type RestaurantMatch,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { applyOptimisticQty } from '../lib/cartOptimistic';
import { getFoodImage } from '../lib/foodImage';

const CUISINE_OPTIONS = [
  'Biryani',
  'North Indian',
  'South Indian',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
] as const;

type SortOption = 'relevance' | 'rating' | 'eta' | 'price_asc';

export function DiscoverySection({ initialQuery = '' }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);
  const [vegOnly, setVegOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [maxEta, setMaxEta] = useState<number | null>(null);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [spice, setSpice] = useState<'mild' | 'spicy' | null>(null);
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [openNow, setOpenNow] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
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
      if (maxPrice !== null) params.set('max_price', String(maxPrice));
      if (maxEta !== null) params.set('max_eta', String(maxEta));
      if (minRating !== null) params.set('min_rating', String(minRating));
      if (spice === 'mild') params.set('spice_max', '2');
      if (spice === 'spicy') params.set('spice_min', '3');
      if (cuisine) params.set('cuisine', cuisine);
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
  }, [query, vegOnly, maxPrice, maxEta, minRating, spice, cuisine, openNow]);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const hasActiveFilters =
    vegOnly ||
    maxPrice !== null ||
    maxEta !== null ||
    minRating !== null ||
    spice !== null ||
    cuisine !== null ||
    openNow;

  function clearAllFilters() {
    setVegOnly(false);
    setMaxPrice(null);
    setMaxEta(null);
    setMinRating(null);
    setSpice(null);
    setCuisine(null);
    setOpenNow(false);
  }

  const sortedResults = React.useMemo(() => {
    if (sortBy === 'relevance') return results;
    const copy = [...results];
    if (sortBy === 'rating') {
      return copy.sort((a, b) => b.rating - a.rating);
    }
    if (sortBy === 'eta') {
      return copy.sort((a, b) => a.eta_min - b.eta_min);
    }
    const minPriceOf = (r: RestaurantMatch) =>
      r.matching_dishes.length ? Math.min(...r.matching_dishes.map((d) => d.price)) : Number.MAX_SAFE_INTEGER;
    return copy.sort((a, b) => minPriceOf(a) - minPriceOf(b));
  }, [results, sortBy]);

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-medium border transition-all active:scale-95 ${
      active
        ? 'bg-[#F4600C] text-white border-[#F4600C] shadow-sm'
        : 'bg-white text-[#1F1512] border-[#F0E3D8] hover:border-[#F4600C]'
    }`;

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8 grid lg:grid-cols-[240px_1fr] gap-8 items-start">
      {/* Left Filters Sidebar */}
      <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block space-y-4 lg:sticky lg:top-24`}>
        <div className="flex items-center justify-between">
          <h2 className="font-serif-brand text-xl text-[#1F1512]">Filters</h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-semibold text-[#F4600C] hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setVegOnly((v) => !v)} className={chipClass(vegOnly)}>
              Vegetarian
            </button>
            <button type="button" onClick={() => setOpenNow((v) => !v)} className={chipClass(openNow)}>
              Open now
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#75665F]">
              Price
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[150, 300, 500].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setMaxPrice((cur) => (cur === p ? null : p))}
                  className={chipClass(maxPrice === p)}
                >
                  Under ₹{p}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#75665F]">
              Delivery &amp; Rating
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[20, 30].map((eta) => (
                <button
                  key={eta}
                  type="button"
                  onClick={() => setMaxEta((cur) => (cur === eta ? null : eta))}
                  className={chipClass(maxEta === eta)}
                >
                  Under {eta} min
                </button>
              ))}
              {[4, 4.5].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setMinRating((cur) => (cur === r ? null : r))}
                  className={chipClass(minRating === r)}
                >
                  {r}+ ★
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#75665F]">
              Spice
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSpice((cur) => (cur === 'mild' ? null : 'mild'))}
                className={chipClass(spice === 'mild')}
              >
                Mild
              </button>
              <button
                type="button"
                onClick={() => setSpice((cur) => (cur === 'spicy' ? null : 'spicy'))}
                className={chipClass(spice === 'spicy')}
              >
                Spicy
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#75665F]">
              Cuisine
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CUISINE_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCuisine((cur) => (cur === c ? null : c))}
                  className={chipClass(cuisine === c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-[#75665F] pt-1">
          Your diet and allergy filters stay on.
        </p>
      </aside>

      {/* Restaurants Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-serif-brand text-2xl text-[#1F1512]">
              {query ? `Results for "${query}"` : 'Restaurants near you'}
            </h1>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className="lg:hidden shrink-0 rounded-full border border-[#F0E3D8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1F1512] hover:border-[#F4600C]"
            >
              {mobileFiltersOpen ? 'Hide filters' : 'Filters'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Sort restaurants"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="shrink-0 whitespace-nowrap rounded-full border border-[#F0E3D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1F1512] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="rating">Sort: Top rated</option>
              <option value="eta">Sort: Fastest</option>
              <option value="price_asc">Sort: Price low to high</option>
            </select>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by dish or restaurant..."
              className="sm:hidden w-full rounded-full border border-[#F0E3D8] bg-white px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
            />
          </div>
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
        ) : sortedResults.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            No restaurants matched your filters.{' '}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="font-semibold text-[#F4600C] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedResults.map((r, idx) => {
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
  const { cart, setCart, profile } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dishQuery, setDishQuery] = useState('');
  const [dishVegOnly, setDishVegOnly] = useState(false);
  const [dishJainOnly, setDishJainOnly] = useState(false);
  const [dishMaxPrice, setDishMaxPrice] = useState<number | null>(null);
  const [dishSpice, setDishSpice] = useState<'mild' | 'spicy' | null>(null);
  const [dishDairyFree, setDishDairyFree] = useState(false);
  const [dishNutFree, setDishNutFree] = useState(false);
  const [dishSort, setDishSort] = useState<'default' | 'price_asc' | 'price_desc'>('default');

  const hasDishFilters =
    dishQuery.trim() !== '' ||
    dishVegOnly ||
    dishJainOnly ||
    dishMaxPrice !== null ||
    dishSpice !== null ||
    dishDairyFree ||
    dishNutFree ||
    dishSort !== 'default';

  function clearDishFilters() {
    setDishQuery('');
    setDishVegOnly(false);
    setDishJainOnly(false);
    setDishMaxPrice(null);
    setDishSpice(null);
    setDishDairyFree(false);
    setDishNutFree(false);
    setDishSort('default');
  }

  const filteredDishes = React.useMemo(() => {
    if (!menu) return [];
    const q = dishQuery.trim().toLowerCase();
    const list = menu.dishes.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q)) return false;
      if (dishVegOnly && d.diet_class !== 'veg') return false;
      if (dishJainOnly && !d.jain) return false;
      if (dishMaxPrice !== null && d.price > dishMaxPrice) return false;
      if (dishSpice === 'mild' && d.spice_level > 2) return false;
      if (dishSpice === 'spicy' && d.spice_level < 3) return false;
      if (dishDairyFree && d.allergens.includes('dairy')) return false;
      if (
        dishNutFree &&
        d.allergens.some((a) => a === 'peanut' || a === 'tree_nut')
      ) {
        return false;
      }
      return true;
    });
    if (dishSort === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (dishSort === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [menu, dishQuery, dishVegOnly, dishJainOnly, dishMaxPrice, dishSpice, dishDairyFree, dishNutFree, dishSort]);

  const dishChipClass = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium border transition-all active:scale-95 ${
      active
        ? 'bg-[#F4600C] text-white border-[#F4600C] shadow-sm'
        : 'bg-white text-[#1F1512] border-[#F0E3D8] hover:border-[#F4600C]'
    }`;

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
    const previousCart = cart;
    setBusyId(dishId);
    setError(null);
    const dish = menu?.dishes.find((d) => d.id === dishId);
    if (dish && menu && (!cart?.restaurant || cart.restaurant.id === menu.restaurant.id)) {
      const existing = cart?.items.find((i) => i.dish_id === dishId);
      const nextItems = existing
        ? (cart?.items ?? []).map((i) =>
            i.dish_id === dishId
              ? { ...i, quantity: Math.min(20, i.quantity + 1), line_total: i.price * Math.min(20, i.quantity + 1) }
              : i,
          )
        : [
            ...(cart?.items ?? []),
            {
              dish_id: dish.id,
              name: dish.name,
              price: dish.price,
              quantity: 1,
              line_total: dish.price,
              diet_class: dish.diet_class,
              jain: dish.jain,
              spice_level: dish.spice_level,
              allergens: dish.allergens,
              prep_min: 15,
            },
          ];
      setCart({
        restaurant: { id: menu.restaurant.id, name: menu.restaurant.name, is_open: menu.restaurant.is_open },
        items: nextItems,
        total: nextItems.reduce((sum, i) => sum + i.line_total, 0),
        eta_min: cart?.eta_min ?? menu.restaurant.eta_min,
        exclude_allergens: cart?.exclude_allergens ?? [],
        max_budget: cart?.max_budget ?? null,
        version: cart?.version ?? 1,
        warnings: cart?.warnings ?? [],
      });
    }
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
      });
      setCart(res.cart);
    } catch (err) {
      setCart(previousCart);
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

              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
                  <input
                    type="text"
                    value={dishQuery}
                    onChange={(e) => setDishQuery(e.target.value)}
                    placeholder="Search dishes in this menu..."
                    className="w-full sm:max-w-xs rounded-full border border-[#F0E3D8] bg-[#FFF8F1]/60 px-3.5 py-1.5 text-xs text-[#1F1512] placeholder:text-[#75665F] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                  />
                  <div className="flex items-center gap-2 justify-between sm:justify-end">
                    <select
                      aria-label="Sort dishes"
                      value={dishSort}
                      onChange={(e) => setDishSort(e.target.value as 'default' | 'price_asc' | 'price_desc')}
                      className="rounded-full border border-[#F0E3D8] bg-white px-3 py-1.5 text-xs font-medium text-[#1F1512] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                    >
                      <option value="default">Sort: Recommended</option>
                      <option value="price_asc">Price: Low to high</option>
                      <option value="price_desc">Price: High to low</option>
                    </select>
                    {hasDishFilters && (
                      <button
                        type="button"
                        onClick={clearDishFilters}
                        className="rounded-full border border-[#F4600C]/40 px-3 py-1.5 text-xs font-semibold text-[#F4600C] hover:bg-[#FFF8F1] shrink-0"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDishVegOnly((v) => !v)}
                    className={dishChipClass(dishVegOnly)}
                  >
                    Veg only
                  </button>
                  <button
                    type="button"
                    onClick={() => setDishJainOnly((v) => !v)}
                    className={dishChipClass(dishJainOnly)}
                  >
                    Jain
                  </button>
                  {[200, 300].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDishMaxPrice((cur) => (cur === p ? null : p))}
                      className={dishChipClass(dishMaxPrice === p)}
                    >
                      Under ₹{p}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDishSpice((cur) => (cur === 'mild' ? null : 'mild'))}
                    className={dishChipClass(dishSpice === 'mild')}
                  >
                    Mild
                  </button>
                  <button
                    type="button"
                    onClick={() => setDishSpice((cur) => (cur === 'spicy' ? null : 'spicy'))}
                    className={dishChipClass(dishSpice === 'spicy')}
                  >
                    Spicy
                  </button>
                  <button
                    type="button"
                    onClick={() => setDishDairyFree((v) => !v)}
                    className={dishChipClass(dishDairyFree)}
                  >
                    Dairy-free
                  </button>
                  <button
                    type="button"
                    onClick={() => setDishNutFree((v) => !v)}
                    className={dishChipClass(dishNutFree)}
                  >
                    Nut-free
                  </button>
                </div>
              </div>

              {filteredDishes.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-center text-sm text-[#75665F]">
                  No dishes matched your filters.{' '}
                  {hasDishFilters && (
                    <button
                      type="button"
                      onClick={clearDishFilters}
                      className="font-semibold text-[#F4600C] hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {filteredDishes.map((dish, idx) => (
                  <RevealOnScroll key={dish.id} delayMs={Math.min(idx % 2, 1) * 60}>
                    <div className="rounded-2xl bg-white border border-[#F0E3D8] p-3 flex items-center justify-between gap-3 shadow-sm card-lift">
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
                          {dish.allergens.length > 0 &&
                            `, contains ${dish.allergens.map((a) => a.replace(/_/g, ' ')).join(', ')}`}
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
                  </RevealOnScroll>
                ))}
                </div>
              )}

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
    const previousCart = cart;
    setBusyId(dishId);
    setError(null);
    setCart(applyOptimisticQty(cart, dishId, quantity));
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity, mode: 'set' }),
      });
      setCart(res.cart);
    } catch (err) {
      setCart(previousCart);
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#75665F]">Ordering with friends? Share a group link.</p>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await apiFetch<{ group_cart: { code: string } }>('/api/group-carts', {
                    method: 'POST',
                  });
                  navigate(`/group/${res.group_cart.code}`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not start group order');
                }
              }}
              className="rounded-full border border-[#F4600C] px-4 py-1.5 text-xs font-semibold text-[#F4600C] hover:bg-[#F4600C] hover:text-white transition-colors shrink-0"
            >
              Start group order
            </button>
          </div>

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
  const { profile, refreshCart, refreshWallet } = useAuth();
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [highValueStep, setHighValueStep] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'wallet' | 'direct_upi'>('cod');
  const [walletBalance, setWalletBalance] = useState<number>(0);

  useEffect(() => {
    void apiFetch<{ balance: number }>('/api/wallet?limit=1')
      .then((w) => setWalletBalance(w.balance))
      .catch(() => {});
  }, []);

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
          payment_method: paymentMethod,
        }),
      });
      await Promise.all([refreshCart(), refreshWallet()]);
      navigate(`/orders/${res.order.order_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order');
    } finally {
      setPlacing(false);
    }
  }

  async function topupShortfallAndPlace() {
    if (!confirmation) return;
    const shortfall = Math.max(1, confirmation.total - walletBalance);
    setPlacing(true);
    setError(null);
    try {
      const topped = await apiFetch<{ balance: number }>('/api/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({ amount: shortfall, note: 'Order shortfall top-up' }),
      });
      setWalletBalance(topped.balance);
      const res = await apiFetch<{ order: { order_id: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          confirmation_id: confirmation.confirmation_id,
          confirm_high_value: confirmation.requires_high_value_confirm,
          payment_method: 'wallet',
        }),
      });
      await Promise.all([refreshCart(), refreshWallet()]);
      navigate(`/orders/${res.order.order_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not top up and place order');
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

              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-2.5">
                <div className="text-xs font-semibold text-[#1F1512]">Payment method</div>
                <div className="grid sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'cod', label: 'Pay on Delivery', sub: 'Cash or UPI at door' },
                      {
                        id: 'wallet',
                        label: 'Twiggy Wallet',
                        sub: `Balance: ₹${walletBalance}`,
                      },
                      { id: 'direct_upi', label: 'Direct Pay (UPI)', sub: 'Instant UPI pay' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={paymentMethod === opt.id}
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        paymentMethod === opt.id
                          ? 'border-[#F4600C] bg-[#FFF8F1]'
                          : 'border-[#F0E3D8] hover:border-[#F4600C]/50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#1F1512]">{opt.label}</div>
                      <div className="text-[11px] text-[#75665F] mt-0.5">{opt.sub}</div>
                    </button>
                  ))}
                </div>
                {paymentMethod === 'wallet' && walletBalance < confirmation.total && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <span>
                      Wallet is ₹{confirmation.total - walletBalance} short for this order.
                    </span>
                    <button
                      type="button"
                      disabled={placing}
                      onClick={() => void topupShortfallAndPlace()}
                      className="rounded-full bg-[#F4600C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                    >
                      Add ₹{confirmation.total - walletBalance} &amp; Pay
                    </button>
                  </div>
                )}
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
