import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Copy, ShieldCheck, Users } from 'lucide-react';
import { Layout } from '../components/Layout';
import { VegMark } from '../components/VegMark';
import { apiFetch, formatOrderStatus, type CartView } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getFoodImage } from '../lib/foodImage';

interface GroupCartView {
  id: string;
  code: string;
  host_name: string;
  is_host: boolean;
  status: string;
  strictest_diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  excluded_allergens: string[];
  restaurant: { id: string; name: string; is_open: boolean } | null;
  items: Array<{
    id: string;
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
    line_total: number;
    diet_class: 'veg' | 'egg' | 'nonveg';
    added_by_name: string;
  }>;
  total: number;
  available_dishes: Array<{
    id: string;
    name: string;
    price: number;
    diet_class: 'veg' | 'egg' | 'nonveg';
    restaurant_name: string;
  }>;
  order: {
    order_id: string;
    status: string;
    eta_min: number;
    eta_remaining_min: number;
    placed_at: string;
    cancelled_at: string | null;
    total: number;
    restaurant: { id: string; name: string };
    items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
    timeline: Array<{ status: string; at: string; completed: boolean }>;
  } | null;
}

export function GroupOrderPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, setCart } = useAuth();
  const [group, setGroup] = useState<GroupCartView | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const shareUrl = `${window.location.origin}/group/${code ?? ''}`;

  async function loadGroup() {
    if (!code) return;
    try {
      const res = await apiFetch<{ group_cart: GroupCartView }>(`/api/group-carts/${code}`);
      setGroup(res.group_cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load group order');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadGroup();
  }, [code]);

  useEffect(() => {
    if (!code || !group?.order) return;
    if (group.order.status === 'DELIVERED' || group.order.status === 'CANCELLED') return;

    const es = new EventSource(`/api/group-carts/${code}/events`);
    es.addEventListener('status', () => {
      void loadGroup();
    });
    return () => {
      es.close();
    };
  }, [code, group?.order?.order_id, group?.order?.status]);

  async function addItem(dishId: string) {
    if (!code) return;
    setBusyId(dishId);
    setError(null);
    try {
      const res = await apiFetch<{ group_cart: GroupCartView }>(`/api/group-carts/${code}/items`, {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
      });
      setGroup(res.group_cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item');
    } finally {
      setBusyId(null);
    }
  }

  async function checkoutToHost(target: '/confirm' | '/genie?q=Preview%20my%20order') {
    if (!code) return;
    setBusyId('checkout');
    setError(null);
    try {
      const res = await apiFetch<{ cart: CartView }>(`/api/group-carts/${code}/checkout`, {
        method: 'POST',
      });
      setCart(res.cart);
      navigate(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import group cart');
    } finally {
      setBusyId(null);
    }
  }

  const order = group?.order ?? null;
  const riderPoint =
    order?.status === 'DELIVERED'
      ? { x: 460, y: 80 }
      : order?.status === 'OUT_FOR_DELIVERY'
        ? { x: 300, y: 180 }
        : order?.status === 'PREPARING'
          ? { x: 240, y: 240 }
          : { x: 110, y: 310 };

  return (
    <Layout minimal={!user}>
      <div className="max-w-5xl mx-auto px-4 lg:px-8 py-8 space-y-6">
        {loading ? (
          <div className="h-48 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
        ) : !group ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-sm text-red-700">
            {error ?? 'Group order not found.'}
          </div>
        ) : order ? (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#F4600C]" />
                <div>
                  <h1 className="font-serif-brand text-xl text-[#1F1512]">
                    Group Order · Hosted by {group.host_name}
                  </h1>
                  <p className="text-xs text-[#75665F]">
                    Live group tracking — anyone with this link can view the food and track delivery without logging in.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F0E3D8] bg-[#FFF8F1] px-3.5 py-1.5 text-xs font-semibold text-[#F4600C]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Link copied' : 'Copy tracking link'}</span>
              </button>
            </div>

            <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FDECE1] border border-[#F0E3D8] p-5">
                  <div className="text-xs text-[#75665F]">
                    Order #{order.order_id.slice(0, 8).toUpperCase()}
                  </div>
                  <h2 className="font-serif-brand text-2xl text-[#1F1512] mt-1">
                    {order.status === 'DELIVERED'
                      ? 'Delivered'
                      : order.status === 'CANCELLED'
                        ? 'Cancelled'
                        : `${order.eta_remaining_min} min away`}
                  </h2>
                  <div className="text-xs text-[#75665F] mt-1">
                    {order.restaurant.name}, ₹{order.total}
                  </div>
                </div>

                <div
                  aria-live="polite"
                  className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-4"
                >
                  {order.timeline.map((step, idx) => {
                    const isCurrent = step.status === order.status;
                    return (
                      <div key={step.status} className="flex items-start gap-3 relative">
                        {idx < order.timeline.length - 1 && (
                          <span
                            className={`absolute left-[11px] top-6 w-0.5 h-6 ${
                              step.completed ? 'bg-[#F4600C]' : 'bg-[#F0E3D8]'
                            }`}
                          />
                        )}
                        <span
                          className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 ${
                            isCurrent && step.status !== 'DELIVERED' && step.status !== 'CANCELLED'
                              ? 'border-2 border-[#F4600C] bg-white'
                              : step.completed
                                ? 'bg-[#F4600C] text-white'
                                : 'bg-[#F0E3D8]'
                          }`}
                        >
                          {step.completed && !isCurrent && <Check className="h-3.5 w-3.5" />}
                          {isCurrent && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#F4600C] animate-pulse" />
                          )}
                        </span>
                        <div>
                          <div
                            className={`text-xs font-semibold ${
                              isCurrent ? 'text-[#F4600C]' : 'text-[#1F1512]'
                            }`}
                          >
                            {formatOrderStatus(step.status)}
                          </div>
                          <div className="text-[11px] text-[#75665F]">
                            {new Date(step.at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl bg-[#EAF0E8] border border-[#F0E3D8] overflow-hidden relative h-56 sm:h-72 lg:h-[340px]">
                  <svg
                    viewBox="0 0 560 360"
                    className="w-full h-full"
                    role="img"
                    aria-label="Group delivery route illustration"
                  >
                    {[40, 150, 260, 370, 480].map((x) => (
                      <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="360" stroke="#FFF8F1" strokeWidth="10" />
                    ))}
                    {[80, 180, 280].map((y) => (
                      <line key={`hy-${y}`} x1="0" y1={y} x2="560" y2={y} stroke="#FFF8F1" strokeWidth="10" />
                    ))}
                    <polyline
                      points="80,310 240,310 240,180 370,180 370,80 460,80"
                      fill="none"
                      stroke="#F4600C"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="80" cy="310" r="10" fill="#FFF8F1" stroke="#1F1512" strokeWidth="3" />
                    <circle cx="460" cy="80" r="10" fill="#1F1512" />
                    <circle
                      cx={riderPoint.x}
                      cy={riderPoint.y}
                      r="11"
                      fill="#F4600C"
                      stroke="#FFF8F1"
                      strokeWidth="3"
                      style={{ transition: 'cx 0.7s ease-out, cy 0.7s ease-out' }}
                    />
                  </svg>
                </div>

                <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-3">
                  <h3 className="font-serif-brand text-lg text-[#1F1512]">Food in this group order</h3>
                  <ul className="space-y-2 text-xs">
                    {order.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between">
                        <span>
                          {item.quantity}× {item.name}
                        </span>
                        <span className="font-semibold">₹{item.price * item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-[#F0E3D8] flex items-center justify-between font-bold text-sm">
                    <span>Total</span>
                    <span className="text-[#F4600C]">₹{order.total}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
            <div className="space-y-5">
              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-[#F4600C]" />
                    <h1 className="font-serif-brand text-xl">
                      Group Order · Hosted by {group.host_name}
                    </h1>
                  </div>
                  <span className="rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-3 py-1 text-xs font-semibold capitalize">
                    {group.strictest_diet}
                    {group.excluded_allergens.length > 0
                      ? ` · No ${group.excluded_allergens.join(', ')}`
                      : ''}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-[#FFF8F1] border border-[#F0E3D8] px-3.5 py-2.5 text-xs">
                  <span className="font-mono truncate">{shareUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(shareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="ml-2 inline-flex items-center gap-1 text-[#F4600C] font-semibold shrink-0"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[#75665F]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#1E8E4A] shrink-0" />
                    <span>
                      Every dish added is checked against the strictest diet and all participants&apos; allergens.
                    </span>
                  </div>
                  {!user && (
                    <Link
                      to="/login"
                      className="text-[#F4600C] font-semibold underline shrink-0"
                    >
                      Log in to add dishes
                    </Link>
                  )}
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="space-y-3">
                <h2 className="font-serif-brand text-lg">
                  {group.restaurant
                    ? `Safe dishes from ${group.restaurant.name}`
                    : 'Pick a dish to lock the restaurant'}
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {group.available_dishes.map((dish) => (
                    <div
                      key={dish.id}
                      className="rounded-2xl bg-white border border-[#F0E3D8] p-3 flex items-center justify-between gap-3 shadow-sm card-lift"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getFoodImage(dish.name)}
                          alt={dish.name}
                          className="h-12 w-12 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VegMark dietClass={dish.diet_class} />
                            <span className="font-semibold text-xs truncate">{dish.name}</span>
                          </div>
                          <div className="text-[11px] text-[#75665F] truncate">
                            {dish.restaurant_name} · ₹{dish.price}
                          </div>
                        </div>
                      </div>
                      {user && (
                        <button
                          type="button"
                          disabled={group.status !== 'OPEN' || busyId === dish.id}
                          onClick={() => void addItem(dish.id)}
                          className="rounded-full bg-[#F4600C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-40 shrink-0"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Group Cart Summary */}
            <aside className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-4">
              <h2 className="font-serif-brand text-xl">Group cart</h2>
              {group.items.length === 0 ? (
                <p className="text-xs text-[#75665F] py-6 text-center">
                  No dishes added yet. Share the link or add a dish!
                </p>
              ) : (
                <>
                  <ul className="space-y-2.5 text-xs">
                    {group.items.map((item) => (
                      <li key={item.id} className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold">
                            {item.quantity}× {item.name}
                          </div>
                          <div className="text-[11px] text-[#75665F]">
                            Added by {item.added_by_name}
                          </div>
                        </div>
                        <span className="font-semibold">₹{item.line_total}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-3 border-t border-[#F0E3D8] flex items-center justify-between">
                    <span className="text-sm font-bold">Total</span>
                    <span className="text-base font-bold text-[#F4600C]">₹{group.total}</span>
                  </div>

                  {group.is_host && group.status === 'OPEN' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={busyId === 'checkout'}
                        onClick={() => void checkoutToHost('/confirm')}
                        className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                      >
                        {busyId === 'checkout' ? 'Importing...' : 'Import & Review order'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === 'checkout'}
                        onClick={() => void checkoutToHost('/genie?q=Preview%20my%20order')}
                        className="w-full rounded-full border border-[#F4600C] py-2.5 text-xs font-semibold text-[#F4600C] hover:bg-[#FFF8F1] disabled:opacity-50"
                      >
                        Import & Place in Genie Chat
                      </button>
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </div>
    </Layout>
  );
}
