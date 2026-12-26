import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Users } from 'lucide-react';
import { apiFetch, type CartView } from '../lib/api';
import { useAuth } from '../lib/auth';
import { applyOptimisticQty } from '../lib/cartOptimistic';
import { getFoodImage } from '../lib/foodImage';
import { VegMark } from './VegMark';

export function CartPanel({
  title = 'Live cart',
  ctaLabel = 'Review order',
  onCtaClick,
  hideHeader = false,
}: {
  title?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  hideHeader?: boolean;
}) {
  const { cart, setCart } = useAuth();
  const navigate = useNavigate();
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [startingGroup, setStartingGroup] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startGroupOrder() {
    setStartingGroup(true);
    setError(null);
    try {
      const res = await apiFetch<{ group_cart: { code: string } }>('/api/group-carts', {
        method: 'POST',
      });
      navigate(`/group/${res.group_cart.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start group order');
    } finally {
      setStartingGroup(false);
    }
  }

  async function updateQty(dishId: string, quantity: number) {
    const previousCart = cart;
    setBusyDishId(dishId);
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
      setBusyDishId(null);
    }
  }

  return (
    <div
      className={
        hideHeader
          ? 'bg-transparent'
          : 'rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm'
      }
    >
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif-brand text-xl text-[#1F1512]">{title}</h2>
          <button
            type="button"
            disabled={startingGroup}
            onClick={() => void startGroupOrder()}
            className="inline-flex items-center gap-1 rounded-full border border-[#F0E3D8] px-2.5 py-1 text-[11px] font-semibold text-[#75665F] hover:border-[#F4600C] hover:text-[#F4600C] disabled:opacity-50"
          >
            <Users className="h-3 w-3" />
            <span>{startingGroup ? 'Starting...' : 'Group order'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {!cart || cart.items.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#75665F]">
          Empty. Dishes appear here as you choose them.
        </div>
      ) : (
        <div className="mt-2 space-y-4">
          <div className="text-xs text-[#75665F]">
            {cart.restaurant?.name}
            {cart.eta_min !== null && `, ${cart.eta_min} min`}
            {cart.restaurant && !cart.restaurant.is_open && (
              <span className="ml-2 text-red-600 font-semibold">(Closed)</span>
            )}
          </div>

          <ul className="space-y-3">
            {cart.items.map((item) => (
              <li key={item.dish_id} className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getFoodImage(item.name)}
                    alt={item.name}
                    className="h-11 w-11 rounded-xl object-cover shrink-0 bg-[#FFF8F1]"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <VegMark dietClass={item.diet_class} />
                      <span className="text-xs font-semibold text-[#1F1512] truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#1F1512] mt-0.5">
                      ₹{item.price}
                    </div>
                  </div>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-[#F0E3D8] px-2.5 py-1 text-xs font-semibold shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease ${item.name}`}
                    disabled={busyDishId === item.dish_id}
                    onClick={() => void updateQty(item.dish_id, item.quantity - 1)}
                    className="hover:text-[#F4600C] disabled:opacity-40"
                  >
                    −
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${item.name}`}
                    disabled={busyDishId === item.dish_id || item.quantity >= 20}
                    onClick={() => void updateQty(item.dish_id, item.quantity + 1)}
                    className="hover:text-[#F4600C] disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {cart.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 space-y-1">
              {cart.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#F0E3D8] flex items-center justify-between">
            <span className="text-sm font-bold text-[#1F1512]">Total</span>
            <span className="text-base font-bold text-[#F4600C]">₹{cart.total}</span>
          </div>

          {onCtaClick && (
            <button
              type="button"
              onClick={onCtaClick}
              className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors"
            >
              {ctaLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
