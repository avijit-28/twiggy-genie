import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Copy, ExternalLink, Users } from 'lucide-react';
import { Layout } from '../components/Layout';
import { OrderTrackingMap } from '../components/OrderTrackingMap';
import {
  apiFetch,
  formatOrderStatus,
  type CartView,
  type OrderDetail,
  type OrderSummary,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { getFoodImage } from '../lib/foodImage';
import './appPages.css';

function formatOrderDay(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA');
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestStr = yest.toLocaleDateString('en-CA');
  const dStr = d.toLocaleDateString('en-CA');
  if (dStr === todayStr) return 'Today';
  if (dStr === yestStr) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function OrdersPage() {
  const { setCart } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [filter, setFilter] = useState<'all' | 'ongoing' | 'delivered' | 'cancelled'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [limit, setLimit] = useState(6);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const [replacePrompt, setReplacePrompt] = useState<{
    order: OrderSummary;
    items: OrderDetail['items'];
  } | null>(null);

  function showToast(text: string) {
    setToastMsg(text);
    setToastOn(true);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastOn(false), 2400);
  }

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
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const ongoingCount = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
  ).length;
  const deliveredCount = orders.filter((o) => o.status === 'DELIVERED').length;
  const cancelledCount = orders.filter((o) => o.status === 'CANCELLED').length;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'delivered' && o.status !== 'DELIVERED') return false;
      if (filter === 'cancelled' && o.status !== 'CANCELLED') return false;
      if (filter === 'ongoing' && (o.status === 'DELIVERED' || o.status === 'CANCELLED')) {
        return false;
      }
      if (q && !`${o.restaurant.name} ${o.order_id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orders, filter, searchQuery]);

  const visibleOrders = filtered.slice(0, limit);

  async function applyReorderItems(items: OrderDetail['items'], replaceFirst: boolean) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          dish_id: item.dish_id,
          quantity: item.quantity,
          mode: 'set',
          replace_cart: replaceFirst && i === 0,
        }),
      });
      setCart(res.cart);
    }
    showToast('Added to your cart. Nothing is ordered yet.');
  }

  async function handleReorder(ord: OrderSummary) {
    setBusyOrderId(ord.order_id);
    setError(null);
    try {
      const detail = await apiFetch<{ order: OrderDetail }>(`/api/orders/${ord.order_id}`);
      const items = detail.order?.items ?? [];
      if (items.length === 0) {
        try {
          sessionStorage.setItem(
            'wish',
            `Reorder my order #${ord.order_id.slice(0, 8).toUpperCase()} from ${ord.restaurant.name}`,
          );
        } catch {
          // ignore
        }
        navigate('/genie');
        return;
      }
      try {
        await applyReorderItems(items, false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('another restaurant') || msg.toLowerCase().includes('different')) {
          setReplacePrompt({ order: ord, items });
        } else {
          showToast(msg || 'Could not reorder');
        }
      }
    } catch {
      try {
        sessionStorage.setItem(
          'wish',
          `Reorder my order #${ord.order_id.slice(0, 8).toUpperCase()} from ${ord.restaurant.name}`,
        );
      } catch {
        // ignore
      }
      navigate('/genie');
    } finally {
      setBusyOrderId(null);
    }
  }

  const tabDefs: Array<{ id: 'all' | 'ongoing' | 'delivered' | 'cancelled'; label: string }> = [
    { id: 'all', label: `All (${orders.length})` },
    { id: 'ongoing', label: `Ongoing (${ongoingCount})` },
    { id: 'delivered', label: `Delivered (${deliveredCount})` },
    { id: 'cancelled', label: `Cancelled (${cancelledCount})` },
  ];

  // Group visibleOrders by day label
  let lastDay = '';

  return (
    <Layout>
      <div className="app-page">
        <section className="band">
          <div className="wrap narrow band-row">
            <div>
              <h1>My orders</h1>
              <p id="summary">
                {orders.length} total · {ongoingCount} ongoing · {deliveredCount} delivered
              </p>
            </div>
            <img className="band-genie" src="/landing/assets/genie/dosa.webp" alt="" />
          </div>
        </section>

        <div className="wrap narrow lift">
          <div className="orders-toolbar">
            <div className="tabs" id="tabs" role="group" aria-label="Filter orders">
              {tabDefs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="chip"
                  aria-pressed={filter === t.id}
                  onClick={() => {
                    setFilter(t.id);
                    setLimit(6);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              className="orders-search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setLimit(6);
              }}
              placeholder="Search your orders"
              aria-label="Search your orders"
            />
          </div>

          <p className="count" id="shown" aria-live="polite">
            Showing {visibleOrders.length} of {filtered.length} orders
          </p>

          {error && (
            <div className="mt-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div id="list">
            {loading ? (
              <div className="mt-4 space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-[18px] bg-white border border-[#EFE2D6] animate-pulse"
                  />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty panel">
                <img src="/landing/assets/genie/dal.webp" alt="" />
                <p>
                  {searchQuery.trim()
                    ? 'No order matches your search.'
                    : 'No orders in this view.'}
                </p>
                <Link className="btn" to="/genie">
                  Ask Genie to order
                </Link>
              </div>
            ) : (
              visibleOrders.map((ord, idx) => {
                const dayLabel = formatOrderDay(ord.placed_at);
                const showDateHeader = dayLabel !== lastDay;
                lastDay = dayLabel;

                const statusClass =
                  ord.status === 'DELIVERED'
                    ? 'delivered'
                    : ord.status === 'CANCELLED'
                      ? 'cancelled'
                      : 'ongoing';

                const statusText =
                  ord.status === 'DELIVERED'
                    ? 'Delivered'
                    : ord.status === 'CANCELLED'
                      ? 'Cancelled'
                      : formatOrderStatus(ord.status);

                const payLabel =
                  ord.payment_status === 'PAID'
                    ? 'Paid'
                    : ord.payment_status === 'REFUNDED'
                      ? 'Refunded'
                      : 'Payment pending';

                return (
                  <React.Fragment key={ord.order_id}>
                    {showDateHeader && <h2 className="date">{dayLabel}</h2>}
                    <article
                      className="order panel"
                      style={{ animationDelay: `${(idx % 6) * 60}ms` }}
                    >
                      <img src={getFoodImage(ord.restaurant.name)} alt="" />
                      <div className="what">
                        <p className="title">
                          <span>{ord.restaurant.name}</span>
                          <span className={`badge ${statusClass}`}>{statusText}</span>
                        </p>
                        <p className="sub">
                          #{ord.order_id.slice(0, 8).toUpperCase()} · {payLabel}
                        </p>
                      </div>
                      <b className="price">₹{ord.total}</b>
                      <div className="acts">
                        {ord.status === 'DELIVERED' ? (
                          <>
                            <Link className="clear" to={`/orders/${ord.order_id}`}>
                              Details
                            </Link>
                            <button
                              type="button"
                              className="btn small"
                              disabled={busyOrderId === ord.order_id}
                              onClick={() => void handleReorder(ord)}
                            >
                              {busyOrderId === ord.order_id ? 'Adding…' : 'Reorder'}
                            </button>
                          </>
                        ) : (
                          <Link className="btn small" to={`/orders/${ord.order_id}`}>
                            {ord.status === 'CANCELLED' ? 'Details' : 'Track'}
                          </Link>
                        )}
                      </div>
                    </article>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <button
            type="button"
            className="btn light more"
            id="more"
            hidden={filtered.length <= limit}
            onClick={() => setLimit((l) => l + 6)}
          >
            Show more
          </button>
        </div>

        {replacePrompt && (
          <div className="modal-backdrop" onClick={() => setReplacePrompt(null)}>
            <dialog
              className="modal"
              open
              aria-labelledby="replace-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="replace-title">Replace your cart?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setReplacePrompt(null)}
                >
                  ×
                </button>
              </div>
              <p>
                Your cart has dishes from another restaurant. Replace them with{' '}
                {replacePrompt.order.restaurant.name}?
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setReplacePrompt(null)}
                >
                  Keep my cart
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const items = replacePrompt.items;
                    setReplacePrompt(null);
                    void applyReorderItems(items, true);
                  }}
                >
                  Replace
                </button>
              </div>
            </dialog>
          </div>
        )}

        <p className={`toast${toastOn ? ' on' : ''}`} role="status">
          {toastMsg}
        </p>
      </div>
    </Layout>
  );
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { refreshWallet, setCart } = useAuth();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [copiedGroupLink, setCopiedGroupLink] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [replaceCartOpen, setReplaceCartOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  function showToast(text: string) {
    setToastMsg(text);
    setToastOn(true);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastOn(false), 2400);
  }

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
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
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

  async function confirmCancel() {
    if (!id) return;
    setCancelling(true);
    setError(null);
    try {
      await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST' });
      setCancelOpen(false);
      await Promise.all([fetchOrder(), refreshWallet()]);
      showToast(
        order?.payment_method === 'wallet'
          ? 'Order cancelled. Refunded to your wallet.'
          : 'Order cancelled.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order');
    } finally {
      setCancelling(false);
    }
  }

  async function applyReorder(replaceFirst: boolean) {
    if (!order) return;
    setReordering(true);
    try {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i]!;
        const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({
            dish_id: item.dish_id,
            quantity: item.quantity,
            mode: 'set',
            replace_cart: replaceFirst && i === 0,
          }),
        });
        setCart(res.cart);
      }
      showToast('Added to your cart. Nothing is ordered yet.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reorder';
      if (
        !replaceFirst &&
        (msg.toLowerCase().includes('another restaurant') ||
          msg.toLowerCase().includes('different'))
      ) {
        setReplaceCartOpen(true);
      } else {
        showToast(msg);
      }
    } finally {
      setReordering(false);
    }
  }

  const isCancelled = order?.status === 'CANCELLED';
  const isDelivered = order?.status === 'DELIVERED';
  const badgeClass = isCancelled ? 'cancelled' : isDelivered ? 'delivered' : 'ongoing';
  const badgeLabel = isCancelled ? 'Cancelled' : isDelivered ? 'Delivered' : 'Ongoing';

  return (
    <Layout>
      <div className="app-page">
        <div className="wrap tracking" id="tracking">
          <Link className="back" to="/orders">
            ← All orders
          </Link>

          {loading ? (
            <div className="col-span-full h-64 rounded-[18px] bg-white border border-[#EFE2D6] animate-pulse" />
          ) : !order ? (
            <div className="empty panel">
              <img src="/landing/assets/genie/dal.webp" alt="" />
              <p>{error ?? 'We could not find this order.'}</p>
              <Link className="btn" to="/orders">
                All orders
              </Link>
            </div>
          ) : (
            <>
              {order.group_code && (
                <div className="tracking-group panel p-4 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#FFF1E6] to-white">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#E65410]/15 text-[#E65410] flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="badge ongoing">Group Order</span>
                        <span className="text-xs font-semibold">
                          Share live status
                        </span>
                      </div>
                      <Link
                        to={`/group/${order.group_code}`}
                        className="block font-mono text-xs text-[#E65410] underline truncate mt-0.5"
                      >
                        {`${window.location.origin}/group/${order.group_code}`}
                      </Link>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      className="btn light small inline-flex items-center gap-1.5"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `${window.location.origin}/group/${order.group_code}`,
                        );
                        setCopiedGroupLink(true);
                        window.setTimeout(() => setCopiedGroupLink(false), 1500);
                      }}
                    >
                      {copiedGroupLink ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedGroupLink ? 'Copied' : 'Copy link'}</span>
                    </button>
                    <Link
                      to={`/group/${order.group_code}`}
                      className="btn small inline-flex items-center gap-1.5"
                    >
                      <span>Open group view</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}

              <div className="tracking-left">
                <section
                  className="hero-card"
                  data-state={isCancelled ? 'cancelled' : isDelivered ? 'delivered' : 'ongoing'}
                >
                  <p className="hc-top">
                    <span>Order #{order.order_id.slice(0, 8).toUpperCase()}</span>
                    <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
                  </p>
                  <h1 aria-live="polite">
                    {isCancelled
                      ? 'Cancelled'
                      : isDelivered
                        ? 'Delivered'
                        : `${order.eta_remaining_min} min away`}
                  </h1>
                  <p>
                    {order.restaurant.name} · ₹{order.total} ·{' '}
                    {order.payment_status === 'PAID'
                      ? 'Paid'
                      : order.payment_status === 'REFUNDED'
                        ? 'Refunded'
                        : 'Payment pending'}{' '}
                    ·{' '}
                    {new Date(order.placed_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                  <img src="/landing/assets/genie/dosa.webp" alt="" />
                </section>

                <section className="panel timeline" aria-label="Order progress">
                  {isCancelled && <p className="warn mb-3">This order was cancelled.</p>}
                  {!isCancelled && (
                    <ol className="track" aria-live="polite">
                      {order.timeline.map((step) => {
                        const isCurrent = step.status === order.status && !isDelivered;
                        const isDone = step.completed && !isCurrent;
                        return (
                          <li
                            key={step.status}
                            className={isDone || isDelivered ? 'done' : isCurrent ? 'now' : ''}
                            aria-current={isCurrent ? 'step' : undefined}
                          >
                            <span>{formatOrderStatus(step.status)}</span>
                            <small>
                              {new Date(step.at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </small>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {order.can_cancel && (
                    <button
                      type="button"
                      className="clear"
                      disabled={cancelling}
                      onClick={() => setCancelOpen(true)}
                    >
                      {cancelling ? 'Cancelling…' : 'Cancel order'}
                    </button>
                  )}
                </section>

                <section className="panel deliver-card" aria-label="Delivery and actions">
                  <div className="deliver">
                    <p>
                      Delivering to: <b>{order.address}</b>
                    </p>
                    <p className="sub">
                      {isCancelled
                        ? ''
                        : isDelivered
                          ? 'Enjoy your meal!'
                          : 'We will keep this page updated.'}
                    </p>
                  </div>

                  <div className="bill-actions">
                    {isDelivered && (
                      <button
                        type="button"
                        className="btn"
                        disabled={reordering}
                        onClick={() => void applyReorder(false)}
                      >
                        {reordering ? 'Adding…' : 'Reorder'}
                      </button>
                    )}
                    <Link className="btn light" to="/genie">
                      Ask Genie
                    </Link>
                  </div>
                </section>
              </div>

              <div className="tracking-right">
                <div className="tracking-map">
                  <OrderTrackingMap
                    restaurantName={order.restaurant.name}
                    restaurantCoords={
                      order.restaurant.lat != null && order.restaurant.lng != null
                        ? { lat: order.restaurant.lat, lng: order.restaurant.lng }
                        : null
                    }
                    deliveryCoords={order.delivery_coords ?? null}
                    status={order.status}
                    etaRemainingMin={order.eta_remaining_min}
                  />
                </div>

                <section className="panel bill">
                  {error && (
                    <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="bill-head">
                    <h2>{order.restaurant.name}</h2>
                    {order.payment_method && (
                      <span className="badge">
                        {order.payment_method.toUpperCase()} ({order.payment_status ?? 'PENDING'})
                      </span>
                    )}
                  </div>

                  <ul className="lines">
                    {order.items.map((item) => (
                      <li key={item.dish_id}>
                        <span>
                          {item.quantity} × {item.name}
                        </span>
                        <b>₹{item.price * item.quantity}</b>
                      </li>
                    ))}
                  </ul>

                  <p className="total">
                    <span>{order.payment_status === 'PAID' ? 'Total paid' : 'Total'}</span>
                    <b>₹{order.total}</b>
                  </p>
                </section>
              </div>
            </>
          )}
        </div>

        {cancelOpen && (
          <div className="modal-backdrop" onClick={() => setCancelOpen(false)}>
            <dialog
              className="modal"
              open
              aria-labelledby="cancel-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="cancel-title">Cancel this order?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setCancelOpen(false)}
                >
                  ×
                </button>
              </div>
              <p>
                {order?.payment_method === 'wallet'
                  ? `₹${order.total} will be refunded to your Twiggy Wallet right away.`
                  : 'This order will be cancelled before cooking starts.'}
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setCancelOpen(false)}
                >
                  Keep order
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={cancelling}
                  onClick={() => void confirmCancel()}
                >
                  {cancelling ? 'Cancelling…' : 'Cancel order'}
                </button>
              </div>
            </dialog>
          </div>
        )}

        {replaceCartOpen && order && (
          <div className="modal-backdrop" onClick={() => setReplaceCartOpen(false)}>
            <dialog
              className="modal"
              open
              aria-labelledby="replace-detail-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="replace-detail-title">Replace your cart?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setReplaceCartOpen(false)}
                >
                  ×
                </button>
              </div>
              <p>
                Your cart has dishes from another restaurant. Replace them with{' '}
                {order.restaurant.name}?
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setReplaceCartOpen(false)}
                >
                  Keep my cart
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setReplaceCartOpen(false);
                    void applyReorder(true);
                  }}
                >
                  Replace
                </button>
              </div>
            </dialog>
          </div>
        )}

        <p className={`toast${toastOn ? ' on' : ''}`} role="status">
          {toastMsg}
        </p>
      </div>
    </Layout>
  );
}
