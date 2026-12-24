import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy, Users } from 'lucide-react';
import { Layout } from '../components/Layout';
import { RevealOnScroll } from '../components/RevealOnScroll';
import {
  apiFetch,
  formatOrderStatus,
  type OrderDetail,
  type OrderSummary,
} from '../lib/api';
import { getFoodImage } from '../lib/foodImage';

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [filter, setFilter] = useState<'all' | 'delivered' | 'ongoing'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch<{ orders: OrderSummary[] }>('/api/orders');
        if (active) setOrders(res.orders);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load orders');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = orders.filter((o) => {
    if (filter === 'delivered') return o.status === 'DELIVERED';
    if (filter === 'ongoing') return o.status !== 'DELIVERED' && o.status !== 'CANCELLED';
    return true;
  });

  return (
    <Layout>
      <div className="max-w-3xl mx-auto w-full px-4 py-5 sm:py-8 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">My orders</h1>

          <div className="flex items-center gap-2">
            {(['all', 'delivered', 'ongoing'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium border capitalize transition-colors ${
                  filter === tab
                    ? 'bg-[#F4600C] text-white border-[#F4600C]'
                    : 'bg-white text-[#1F1512] border-[#F0E3D8]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            No orders in this view.{' '}
            <Link to="/genie" className="text-[#F4600C] font-semibold underline">
              Ask Genie to order
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((ord, idx) => (
              <RevealOnScroll key={ord.order_id} delayMs={Math.min(idx, 5) * 50}>
                <div className="rounded-2xl bg-white border border-[#F0E3D8] p-3.5 sm:p-4 shadow-sm flex items-center justify-between gap-3 card-lift">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={getFoodImage(ord.restaurant.name)}
                    alt={ord.restaurant.name}
                    className="h-11 w-11 sm:h-12 sm:w-12 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-[#1F1512]">
                      #{ord.order_id.slice(0, 8).toUpperCase()}
                    </div>
                    <div className="text-xs text-[#75665F] truncate">{ord.restaurant.name}</div>
                    <div className="text-[11px] text-[#75665F] truncate">
                      {formatOrderStatus(ord.status)} · {new Date(ord.placed_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-bold text-xs sm:text-sm text-[#1F1512]">₹{ord.total}</span>
                  <Link
                    to={`/orders/${ord.order_id}`}
                    className="rounded-full bg-[#F4600C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308]"
                  >
                    Track
                  </Link>
                </div>
                </div>
              </RevealOnScroll>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [copiedGroupLink, setCopiedGroupLink] = useState(false);

  async function fetchOrder() {
    if (!id) return;
    try {
      const res = await apiFetch<{ order: OrderDetail }>(`/api/orders/${id}`);
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load order');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchOrder();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const es = new EventSource(`/api/orders/${id}/events`, { withCredentials: true });
    es.addEventListener('status', () => {
      void fetchOrder();
    });
    return () => {
      es.close();
    };
  }, [id]);

  async function handleCancel() {
    if (!id) return;
    setCancelling(true);
    setError(null);
    try {
      await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST' });
      await fetchOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order');
    } finally {
      setCancelling(false);
    }
  }

  // Rider marker position along the SVG route based on status
  const riderPoint =
    order?.status === 'DELIVERED'
      ? { x: 460, y: 80 }
      : order?.status === 'OUT_FOR_DELIVERY'
        ? { x: 300, y: 180 }
        : order?.status === 'PREPARING'
          ? { x: 240, y: 240 }
          : { x: 110, y: 310 };

  return (
    <Layout>
      <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8">
        {loading ? (
          <div className="h-64 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
        ) : !order ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-sm text-red-700">
            {error ?? 'Order not found.'}
          </div>
        ) : (
          <div className="grid lg:grid-cols-[300px_1fr] gap-6 items-start">
            {/* Left ETA + Timeline (07-tracking.png) */}
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FDECE1] border border-[#F0E3D8] p-5">
                <div className="text-xs text-[#75665F]">
                  Order #{order.order_id.slice(0, 8).toUpperCase()}
                </div>
                <h1 className="font-serif-brand text-2xl text-[#1F1512] mt-1">
                  {order.status === 'DELIVERED'
                    ? 'Delivered'
                    : order.status === 'CANCELLED'
                      ? 'Cancelled'
                      : `${order.eta_remaining_min} min away`}
                </h1>
                <div className="text-xs text-[#75665F] mt-1">
                  {order.restaurant.name}, ₹{order.total}
                </div>
              </div>

              {order.group_code && (
                <div className="rounded-2xl bg-white border border-[#F0E3D8] p-4 shadow-sm space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1512]">
                    <Users className="h-4 w-4 text-[#F4600C]" />
                    <span>Group order link (no login needed)</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF8F1] border border-[#F0E3D8] px-3 py-2 text-[11px]">
                    <Link
                      to={`/group/${order.group_code}`}
                      className="font-mono text-[#F4600C] underline truncate"
                    >
                      {`${window.location.origin}/group/${order.group_code}`}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `${window.location.origin}/group/${order.group_code}`,
                        );
                        setCopiedGroupLink(true);
                        setTimeout(() => setCopiedGroupLink(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[#F4600C] font-semibold shrink-0"
                    >
                      {copiedGroupLink ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedGroupLink ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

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

            {/* Right Decorative Map + Cancel Rule */}
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#EAF0E8] border border-[#F0E3D8] overflow-hidden relative h-56 sm:h-72 lg:h-[380px]">
                <svg
                  viewBox="0 0 560 360"
                  className="w-full h-full"
                  role="img"
                  aria-label="Delivery route illustration"
                >
                  {/* City blocks */}
                  {[40, 150, 260, 370, 480].map((x) => (
                    <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="360" stroke="#FFF8F1" strokeWidth="10" />
                  ))}
                  {[80, 180, 280].map((y) => (
                    <line key={`hy-${y}`} x1="0" y1={y} x2="560" y2={y} stroke="#FFF8F1" strokeWidth="10" />
                  ))}
                  {/* Orange route */}
                  <polyline
                    points="80,310 240,310 240,180 370,180 370,80 460,80"
                    fill="none"
                    stroke="#F4600C"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Restaurant & Destination */}
                  <circle cx="80" cy="310" r="10" fill="#FFF8F1" stroke="#1F1512" strokeWidth="3" />
                  <circle cx="460" cy="80" r="10" fill="#1F1512" />
                  {/* Live Rider */}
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

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#75665F]">
                  Orders can be cancelled only before cooking starts.
                </p>
                {order.can_cancel ? (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleCancel()}
                    className="rounded-full bg-[#F4600C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel order'}
                  </button>
                ) : (
                  <span className="rounded-full bg-[#EAE3DC] px-5 py-2 text-xs font-semibold text-[#75665F]">
                    Cancel order
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
