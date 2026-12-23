import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Clock, MapPin } from 'lucide-react';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  formatOrderStatus,
  type OrderDetail,
  type OrderSummary,
} from '../lib/api';

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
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

  return (
    <Layout>
      <div className="max-w-3xl mx-auto w-full p-4 lg:p-8 space-y-5">
        <h1 className="font-serif-brand text-2xl">Your Orders</h1>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-8 text-center text-sm text-[#75665F]">
            You haven&apos;t placed any orders yet.{' '}
            <Link to="/genie" className="text-[#F4600C] font-semibold underline">
              Ask Genie to order
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((ord) => (
              <Link
                key={ord.order_id}
                to={`/orders/${ord.order_id}`}
                className="block rounded-2xl bg-white border border-[#F0E3D8] p-4 hover:border-[#F4600C] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-base">{ord.restaurant.name}</div>
                    <div className="text-xs text-[#75665F] mt-0.5">
                      {new Date(ord.placed_at).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                        ord.status === 'DELIVERED'
                          ? 'bg-[#1E8E4A]/10 text-[#1E8E4A]'
                          : ord.status === 'CANCELLED'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-[#F4600C]/10 text-[#F4600C]'
                      }`}
                    >
                      {formatOrderStatus(ord.status)}
                    </span>
                    <div className="text-sm font-bold mt-1">₹{ord.total}</div>
                  </div>
                </div>
              </Link>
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

  return (
    <Layout>
      <div className="max-w-2xl mx-auto w-full p-4 lg:p-8 space-y-5">
        <Link to="/orders" className="text-xs font-semibold text-[#F4600C] hover:underline">
          ← Back to orders
        </Link>

        {loading ? (
          <div className="h-48 rounded-2xl bg-white border border-[#F0E3D8] animate-pulse" />
        ) : !order ? (
          <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 text-sm text-red-700">
            {error ?? 'Order not found.'}
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="font-serif-brand text-2xl">{order.restaurant.name}</h1>
                  <p className="text-xs text-[#75665F] mt-1 inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {order.address}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-[#F4600C]/10 text-[#F4600C] px-3 py-1 text-xs font-semibold">
                    {formatOrderStatus(order.status)}
                  </span>
                  {order.eta_remaining_min > 0 && (
                    <div className="text-xs text-[#75665F] mt-1 inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {order.eta_remaining_min} min left
                    </div>
                  )}
                </div>
              </div>

              {/* Timeline */}
              <div aria-live="polite" className="space-y-2.5 pt-2 border-t border-[#F0E3D8]">
                {order.timeline.map((step) => (
                  <div key={step.status} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      {step.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-[#1E8E4A]" />
                      ) : (
                        <Circle className="h-4 w-4 text-[#F0E3D8]" />
                      )}
                      <span className={step.completed ? 'font-semibold' : 'text-[#75665F]'}>
                        {formatOrderStatus(step.status)}
                      </span>
                    </div>
                    <span className="text-xs text-[#75665F]">
                      {new Date(step.at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              {order.can_cancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                  className="w-full rounded-full border border-red-300 text-red-700 py-2.5 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling...' : 'Cancel Order'}
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 space-y-2">
              <h2 className="font-semibold text-sm">Items</h2>
              {order.items.map((item) => (
                <div key={item.dish_id} className="flex justify-between text-sm">
                  <span>
                    {item.quantity}× {item.name}
                  </span>
                  <span className="font-semibold">₹{item.price * item.quantity}</span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#F0E3D8] flex justify-between font-bold">
                <span>Total</span>
                <span className="text-[#F4600C]">₹{order.total}</span>
              </div>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
