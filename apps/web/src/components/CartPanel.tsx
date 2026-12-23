import React, { useState } from 'react';
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { apiFetch, type CartView } from '../lib/api';
import { useAuth } from '../lib/auth';

export function CartPanel({
  onPreviewRequested,
}: {
  onPreviewRequested?: () => void;
}) {
  const { cart, setCart, profile } = useAuth();
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function updateQty(dishId: string, quantity: number) {
    setBusyDishId(dishId);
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
      setBusyDishId(null);
    }
  }

  return (
    <div className="h-full flex flex-col p-5">
      <div className="flex items-center justify-between pb-4 border-b border-[#F0E3D8]">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-[#F4600C]" />
          <h2 className="font-serif-brand text-lg">Live Cart</h2>
        </div>
        {cart?.eta_min !== null && cart?.eta_min !== undefined && (
          <span className="text-xs font-semibold rounded-full bg-[#1E8E4A]/10 text-[#1E8E4A] px-2.5 py-1">
            ETA {cart.eta_min} min
          </span>
        )}
      </div>

      {error && (
        <div className="mt-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {!cart || cart.items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-[#75665F]">
          <ShoppingBag className="h-10 w-10 mb-3 opacity-30" />
          <p className="text-sm font-medium">Your cart is empty</p>
          <p className="text-xs mt-1 max-w-[220px]">
            Ask Genie for a dish or pick from your usuals to get started.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-xl bg-white border border-[#F0E3D8] p-3">
            <div className="text-xs text-[#75665F]">Ordering from</div>
            <div className="font-semibold text-sm flex items-center justify-between">
              <span>{cart.restaurant?.name}</span>
              {cart.restaurant && !cart.restaurant.is_open && (
                <span className="text-xs text-red-600 font-medium">Closed</span>
              )}
            </div>
          </div>

          <ul className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-1">
            {cart.items.map((item) => (
              <li
                key={item.dish_id}
                className="rounded-xl bg-white border border-[#F0E3D8] p-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                        item.diet_class === 'veg'
                          ? 'bg-[#1E8E4A]'
                          : item.diet_class === 'egg'
                            ? 'bg-amber-500'
                            : 'bg-red-600'
                      }`}
                      title={item.diet_class}
                    />
                    <span className="text-sm font-medium truncate">{item.name}</span>
                  </div>
                  <div className="text-xs text-[#75665F] mt-0.5">
                    ₹{item.price} × {item.quantity} = ₹{item.line_total}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease ${item.name}`}
                    disabled={busyDishId === item.dish_id}
                    onClick={() => void updateQty(item.dish_id, item.quantity - 1)}
                    className="h-7 w-7 rounded-full border border-[#F0E3D8] flex items-center justify-center hover:bg-[#FFF8F1] disabled:opacity-40"
                  >
                    {item.quantity === 1 ? (
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    ) : (
                      <Minus className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <span className="w-5 text-center text-xs font-semibold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${item.name}`}
                    disabled={busyDishId === item.dish_id || item.quantity >= 20}
                    onClick={() => void updateQty(item.dish_id, item.quantity + 1)}
                    className="h-7 w-7 rounded-full border border-[#F0E3D8] flex items-center justify-center hover:bg-[#FFF8F1] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {cart.warnings.length > 0 && (
            <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
              {cart.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-[#F0E3D8] space-y-3">
            <div className="flex items-center justify-between text-xs text-[#75665F]">
              <span>Server safety check</span>
              <span className="text-[#1E8E4A] font-semibold">
                ✓ {profile?.diet.toUpperCase()} · {cart.total <= (profile?.budget ?? 500) ? 'Within budget' : 'Over budget'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#75665F]">Menu Total</span>
              <span className="text-xl font-bold text-[#F4600C]">₹{cart.total}</span>
            </div>

            {onPreviewRequested && (
              <button
                type="button"
                onClick={onPreviewRequested}
                className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors focus:outline-none focus:ring-2 focus:ring-[#F4600C] focus:ring-offset-2"
              >
                Preview Order
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
