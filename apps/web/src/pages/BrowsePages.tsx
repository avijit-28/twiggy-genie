import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Clock, Search as SearchIcon, Star } from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import { apiFetch, type CartView, type RestaurantMatch } from '../lib/api';
import { useAuth } from '../lib/auth';

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [results, setResults] = useState<RestaurantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (vegOnly) params.set('veg', 'true');
    if (openNow) params.set('open_now', 'true');
    if (maxPrice) params.set('max_price', maxPrice);
    params.set('limit', '20');

    try {
      const res = await apiFetch<{ restaurants: RestaurantMatch[] }>(
        `/api/restaurants?${params.toString()}`,
      );
      setResults(res.restaurants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSearch();
  }, [vegOnly, openNow]);

  return (
    <Layout>
      <div className="max-w-4xl mx-auto w-full p-4 lg:p-8 space-y-6">
        <h1 className="font-serif-brand text-2xl">Search Safe Restaurants</h1>

        <form onSubmit={(e) => void runSearch(e)} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon className="h-4 w-4 text-[#75665F] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search dish, cuisine, or restaurant..."
                className="w-full rounded-full border border-[#F0E3D8] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#F4600C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#d95308]"
            >
              Search
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#F0E3D8] px-3 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={vegOnly}
                onChange={(e) => setVegOnly(e.target.checked)}
                className="accent-[#1E8E4A]"
              />
              <span>Veg only</span>
            </label>
            <label className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#F0E3D8] px-3 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={openNow}
                onChange={(e) => setOpenNow(e.target.checked)}
                className="accent-[#F4600C]"
              />
              <span>Open now</span>
            </label>
            <input
              type="number"
              min={50}
              max={5000}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹"
              className="w-24 rounded-full border border-[#F0E3D8] bg-white px-3 py-1.5"
            />
          </div>
        </form>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            No restaurants matched your filters. Try clearing max price or turning off &quot;Open now&quot;.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {results.map((r) => (
              <Link
                key={r.id}
                to={`/restaurants/${r.id}`}
                className={`rounded-2xl bg-white border border-[#F0E3D8] p-4 space-y-2 transition-colors hover:border-[#F4600C] ${
                  !r.is_open ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-base">{r.name}</div>
                    <div className="text-xs text-[#75665F]">{r.cuisines.join(', ')}</div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-2 py-0.5 text-xs font-semibold">
                    <Star className="h-3 w-3 fill-current" />
                    {r.rating.toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#75665F]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {r.eta_min} min
                  </span>
                  <span className={r.is_open ? 'text-[#1E8E4A] font-medium' : 'text-red-600 font-medium'}>
                    {r.is_open ? `${r.matching_dishes.length} safe dishes` : 'Closed'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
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
  const { setCart } = useAuth();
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
    <Layout rightPanel={<CartPanel onPreviewRequested={() => navigate('/genie')} />}>
      <div className="max-w-3xl mx-auto w-full p-4 lg:p-8 space-y-5">
        {loading ? (
          <div className="h-40 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
        ) : !menu ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-sm text-red-700">
            {error ?? 'Restaurant not found.'}
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="font-serif-brand text-2xl">{menu.restaurant.name}</h1>
                  <p className="text-xs text-[#75665F] mt-1">
                    {menu.restaurant.cuisines.join(', ')} · {menu.restaurant.city} ·{' '}
                    {menu.restaurant.opens_at}–{menu.restaurant.closes_at}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    menu.restaurant.is_open
                      ? 'bg-[#1E8E4A]/10 text-[#1E8E4A]'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {menu.restaurant.is_open ? `Open · ${menu.restaurant.eta_min} min` : 'Closed'}
                </span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="space-y-2.5">
              {menu.dishes.map((dish) => (
                <div
                  key={dish.id}
                  className="rounded-2xl bg-white border border-[#F0E3D8] p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${
                          dish.diet_class === 'veg'
                            ? 'bg-[#1E8E4A]'
                            : dish.diet_class === 'egg'
                              ? 'bg-amber-500'
                              : 'bg-red-600'
                        }`}
                      />
                      <span className="font-semibold text-sm">{dish.name}</span>
                      {dish.jain && (
                        <span className="rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-2 py-0.5 text-[10px] font-semibold">
                          Jain
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#75665F] mt-1">
                      ₹{dish.price} · {dish.prep_min} min prep
                      {dish.allergens.length > 0 && ` · Allergens: ${dish.allergens.join(', ')}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!menu.restaurant.is_open || busyId === dish.id}
                    onClick={() => void addDish(dish.id)}
                    className="rounded-full bg-[#F4600C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-40 shrink-0"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}

export function CartPage() {
  const navigate = useNavigate();
  return (
    <Layout>
      <div className="max-w-lg mx-auto w-full p-4 lg:p-8">
        <div className="rounded-2xl bg-white border border-[#F0E3D8] overflow-hidden">
          <CartPanel onPreviewRequested={() => navigate('/genie')} />
        </div>
      </div>
    </Layout>
  );
}
