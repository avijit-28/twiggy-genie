import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, Mic, MicOff, RotateCcw, Sparkles, Star } from 'lucide-react';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  type CartView,
  type RestaurantMatch,
  type UsualOrder,
} from '../lib/api';
import { useAuth } from '../lib/auth';

export function HomePage() {
  const { profile, setCart } = useAuth();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [usuals, setUsuals] = useState<UsualOrder[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  function toggleVoice() {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Rec) {
      setError('Voice input requires a browser with Web Speech API (e.g., Chrome).');
      return;
    }
    const rec = new Rec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const t = ev.results[0]?.[0]?.transcript ?? '';
      if (t) setPrompt((prev) => (prev ? `${prev} ${t}` : t));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [uRes, rRes] = await Promise.all([
          apiFetch<{ usuals: UsualOrder[] }>('/api/me/usuals'),
          apiFetch<{ restaurants: RestaurantMatch[] }>('/api/restaurants?open_now=true&limit=6'),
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

  function askGenie(e: React.FormEvent) {
    e.preventDefault();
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
      navigate('/genie');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder usual');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto w-full p-4 lg:p-8 space-y-8">
        {/* Hero Ask Genie */}
        <section className="rounded-2xl bg-[#1B1411] text-[#FFF8F1] p-6 lg:p-8 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F4600C]">
            <Sparkles className="h-4 w-4" />
            <span>Safe AI Food Ordering · {profile?.city}</span>
          </div>
          <h1 className="font-serif-brand text-2xl lg:text-3xl mt-2">
            What are you craving today?
          </h1>
          <p className="text-sm text-[#E7D8CD] mt-1">
            Filtered automatically for <span className="font-semibold capitalize">{profile?.diet}</span>
            {profile?.allergens.length
              ? ` · No ${profile.allergens.join(', ')}`
              : ''}
            {` · Budget ₹${profile?.budget ?? 500}`}
          </p>

          <form onSubmit={askGenie} className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 flex items-center gap-2">
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={listening ? 'Stop voice input' : 'Speak your order'}
                className={`rounded-full p-3 transition-colors shrink-0 ${
                  listening
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-[#2E2522] border border-[#FFF8F1]/15 text-[#E7D8CD] hover:text-white'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder='Try "Something spicy under ₹300" or "Paneer biryani"...'
                className="flex-1 rounded-full bg-[#2E2522] border border-[#FFF8F1]/15 px-5 py-3 text-sm text-white placeholder:text-[#E7D8CD]/60 focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#F4600C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors shrink-0"
            >
              Ask Genie
            </button>
          </form>
        </section>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Usual Orders */}
        {usuals.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-serif-brand text-xl">Your Usual Orders</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {usuals.map((u) => (
                <div
                  key={`${u.restaurant_id}-${u.last_ordered_at}`}
                  className="rounded-2xl bg-white border border-[#F0E3D8] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{u.restaurant_name}</span>
                      <span className="text-xs text-[#75665F]">Ordered {u.order_count}×</span>
                    </div>
                    <p className="text-xs text-[#75665F] mt-1">
                      {u.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#F0E3D8]">
                    <span className="font-bold text-sm text-[#F4600C]">₹{u.total}</span>
                    <button
                      type="button"
                      disabled={busyId === u.restaurant_id}
                      onClick={() => void reorderUsual(u)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8F1] border border-[#F0E3D8] px-3.5 py-1.5 text-xs font-semibold hover:border-[#F4600C] hover:text-[#F4600C]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Order again</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Safe Best Sellers */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-brand text-xl">Safe Picks in {profile?.city}</h2>
            <Link to="/search" className="text-xs font-semibold text-[#F4600C] hover:underline">
              Browse all →
            </Link>
          </div>

          {loading ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-40 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse"
                />
              ))}
            </div>
          ) : restaurants.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-center text-sm text-[#75665F]">
              No open restaurants matched your current filters. Try browsing{' '}
              <Link to="/search" className="text-[#F4600C] font-semibold underline">
                all restaurants
              </Link>
              .
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {restaurants.map((r) => {
                const topDish = r.matching_dishes[0];
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white border border-[#F0E3D8] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/restaurants/${r.id}`}
                            className="font-semibold text-base hover:text-[#F4600C]"
                          >
                            {r.name}
                          </Link>
                          <div className="text-xs text-[#75665F]">{r.cuisines.join(', ')}</div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-2 py-0.5 text-xs font-semibold shrink-0">
                          <Star className="h-3 w-3 fill-current" />
                          {r.rating.toFixed(1)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#75665F] mt-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {r.eta_min} min
                        </span>
                        <span className="text-[#1E8E4A] font-medium">Open now</span>
                      </div>
                    </div>

                    {topDish && (
                      <div className="rounded-xl bg-[#FFF8F1] p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{topDish.name}</div>
                          <div className="text-xs text-[#75665F]">₹{topDish.price}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === topDish.id}
                          onClick={() => void addDish(topDish.id)}
                          className="rounded-full bg-[#F4600C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
