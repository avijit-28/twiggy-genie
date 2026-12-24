import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mic } from 'lucide-react';
import { Layout } from '../components/Layout';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { VegMark } from '../components/VegMark';
import { DiscoverySection } from './BrowsePages';
import {
  apiFetch,
  type CartView,
  type RestaurantMatch,
  type UsualOrder,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { getFoodImage } from '../lib/foodImage';
import { getIstMealContext } from '../lib/mealTime';

export function HomePage() {
  const { setCart } = useAuth();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [usuals, setUsuals] = useState<UsualOrder[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [uRes, rRes] = await Promise.all([
          apiFetch<{ usuals: UsualOrder[] }>('/api/me/usuals'),
          apiFetch<{ restaurants: RestaurantMatch[] }>('/api/restaurants?open_now=true&limit=8'),
        ]);
        if (!active) return;
        setUsuals(uRes.usuals);
        setRestaurants(rRes.restaurants);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load home');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  function goToGenie(e?: React.FormEvent) {
    e?.preventDefault();
    const q = prompt.trim();
    navigate(q ? `/genie?q=${encodeURIComponent(q)}` : '/genie');
  }

  async function addDish(dishId: string) {
    setBusyId(dishId);
    setError(null);
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
      });
      setCart(res.cart);
      navigate('/genie');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add dish');
    } finally {
      setBusyId(null);
    }
  }

  async function reorderUsual(usual: UsualOrder) {
    setBusyId(usual.restaurant_id);
    setError(null);
    try {
      for (let i = 0; i < usual.items.length; i++) {
        const item = usual.items[i]!;
        const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({
            dish_id: item.dish_id,
            quantity: item.quantity,
            mode: 'set',
            replace_cart: i === 0,
          }),
        });
        setCart(res.cart);
      }
      navigate('/cart');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder usual');
    } finally {
      setBusyId(null);
    }
  }

  // Flatten top safe dishes across open restaurants for the 4-card Best Sellers row.
  const bestSellerDishes = restaurants
    .flatMap((r) =>
      r.matching_dishes.slice(0, 1).map((d) => ({
        ...d,
        restaurantId: r.id,
        restaurantName: r.name,
        cuisine: r.cuisines[0] ?? '',
      })),
    )
    .slice(0, 4);

  const topUsual = usuals[0];
  const meal = getIstMealContext();

  return (
    <Layout>
      {/* Full-width Dark Hero Banner (01-home.png) */}
      <section className="relative bg-[#1B1411] text-white overflow-hidden">
        <img
          src="/images/biryani-hero.jpg"
          alt="Warm Indian food"
          className="absolute right-0 top-0 h-full w-full md:w-3/5 object-cover opacity-55 md:opacity-80"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #1B1411 0%, #1B1411 42%, rgba(27,20,17,0.75) 68%, rgba(27,20,17,0.2) 100%)',
          }}
        />

        <div className="relative max-w-[1280px] mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="max-w-lg space-y-5 animate-hero-enter">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F4600C]/20 text-[#F4600C] px-3 py-1 text-xs font-semibold">
              {meal.label} · {meal.greeting}
            </div>
            <h1 className="font-serif-brand text-3xl lg:text-4xl leading-tight">
              What are you craving today?
            </h1>

            <form onSubmit={goToGenie} className="relative flex items-center">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={meal.suggestions[0] ?? 'Spicy, veg, under ₹300, in 30 minutes'}
                className="w-full rounded-full bg-white text-[#1F1512] pl-5 pr-12 py-3 text-sm placeholder:text-[#75665F] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
              <button
                type="button"
                aria-label="Voice order with Genie"
                onClick={() => navigate('/genie?voice=1')}
                className="absolute right-1.5 h-9 w-9 rounded-full bg-[#F4600C] text-white flex items-center justify-center hover:bg-[#d95308]"
              >
                <Mic className="h-4 w-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => goToGenie()}
                className="rounded-full bg-[#F4600C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors"
              >
                Order now
              </button>
              <Link
                to="/genie"
                className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-[#1F1512] hover:bg-[#FFF8F1] transition-colors"
              >
                Chat with Genie
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Best Sellers + Usual Pill */}
      <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-brand text-xl text-[#F4600C]">Best sellers for you</h2>

          {topUsual && (
            <button
              type="button"
              disabled={busyId === topUsual.restaurant_id}
              onClick={() => void reorderUsual(topUsual)}
              className="rounded-full bg-white border border-[#F0E3D8] px-4 py-1.5 text-xs font-medium text-[#1F1512] hover:border-[#F4600C] transition-colors"
            >
              Your usual:{' '}
              <span className="font-semibold">
                {topUsual.items.map((i) => i.name).join(' and ')}, ₹{topUsual.total}
              </span>
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-60 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse"
              />
            ))}
          </div>
        ) : bestSellerDishes.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            No open restaurants matched your current filters.{' '}
            <Link to="/search" className="text-[#F4600C] font-semibold underline">
              Browse all restaurants
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {bestSellerDishes.map((dish, idx) => (
              <RevealOnScroll key={dish.id} delayMs={idx * 65}>
                <div className="rounded-2xl bg-white border border-[#F0E3D8] overflow-hidden shadow-sm flex flex-col h-full card-lift">
                  <Link to={`/restaurants/${dish.restaurantId}`} className="block h-36 overflow-hidden">
                    <img
                      src={getFoodImage(dish.name, dish.cuisine)}
                      alt={dish.name}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  </Link>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <VegMark dietClass={dish.diet_class} />
                        <Link
                          to={`/restaurants/${dish.restaurantId}`}
                          className="font-semibold text-sm text-[#1F1512] truncate hover:text-[#F4600C]"
                        >
                          {dish.name}
                        </Link>
                      </div>
                      <div className="text-xs text-[#75665F] mt-0.5 truncate">
                        {dish.restaurantName}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#1F1512]">₹{dish.price}</span>
                      <button
                        type="button"
                        disabled={busyId === dish.id}
                        onClick={() => void addDish(dish.id)}
                        className="rounded-full border border-[#F4600C] px-4 py-1 text-xs font-semibold text-[#F4600C] hover:bg-[#F4600C] hover:text-white transition-colors"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </RevealOnScroll>
            ))}
          </div>
        )}
      </div>

      {/* Scroll down on Home seamlessly reveals Restaurants & Filters */}
      <div className="border-t border-[#F0E3D8]/80">
        <DiscoverySection />
      </div>
    </Layout>
  );
}
