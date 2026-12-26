import type { CartView } from './api';

export function applyOptimisticQty(cart: CartView | null, dishId: string, quantity: number): CartView | null {
  if (!cart) return cart;
  const items =
    quantity <= 0
      ? cart.items.filter((i) => i.dish_id !== dishId)
      : cart.items.map((i) =>
          i.dish_id === dishId
            ? { ...i, quantity, line_total: i.price * quantity }
            : i,
        );

  if (items.length === 0) {
    return {
      ...cart,
      restaurant: null,
      items: [],
      total: 0,
      eta_min: null,
      warnings: [],
    };
  }

  return {
    ...cart,
    items,
    total: items.reduce((sum, i) => sum + i.line_total, 0),
  };
}
