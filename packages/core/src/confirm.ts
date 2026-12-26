import crypto from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { ConfirmationItemSnapshot, Db } from '@twiggy/db';
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  groupCarts,
  orderItems,
  orders,
  profiles,
  restaurants,
} from '@twiggy/db';
import { AppError, type PaymentMethod, type PaymentStatus } from '@twiggy/shared';
import { etaMinutes, haversineKm } from './eta.js';
import { checkDish, sanitizeText } from './guardrails/dish.js';
import { buildOrderSchedule } from './orders.js';
import { debitWalletTx } from './wallet.js';

export interface OrderConfig {
  ttlSeconds: number;
  highValueLimit: number;
  simSpeed: number;
}

export function computeCartHash(
  restaurantId: string,
  items: ReadonlyArray<{ dishId: string; quantity: number; price: number }>,
  total: number,
): string {
  const sorted = [...items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}:${i.price}`)
    .join(',');
  return crypto
    .createHash('sha256')
    .update(`${restaurantId}|${sorted}|${total}`)
    .digest('hex');
}

async function loadValidatedCartState(dbOrTx: Pick<Db, 'select'>, userId: string) {
  const [profile] = await dbOrTx
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Complete onboarding first.', 404);
  }

  const [cart] = await dbOrTx
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (!cart || !cart.restaurantId) {
    throw new AppError(
      'EMPTY_CART',
      'Your cart is empty.',
      'Add at least one dish to your cart before previewing an order.',
      400,
    );
  }

  const rows = await dbOrTx
    .select({
      dishId: dishes.id,
      name: dishes.name,
      price: dishes.price,
      quantity: cartItems.quantity,
      dietClass: dishes.dietClass,
      jain: dishes.jain,
      allergens: dishes.allergens,
      allergensKnown: dishes.allergensKnown,
      prepMin: dishes.prepMin,
      restId: restaurants.id,
      restName: restaurants.name,
      restLat: restaurants.lat,
      restLng: restaurants.lng,
      restIsOpen: restaurants.isOpen,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.cartId, cart.id));

  if (rows.length === 0) {
    throw new AppError(
      'EMPTY_CART',
      'Your cart is empty.',
      'Add at least one dish to your cart before previewing an order.',
      400,
    );
  }

  const first = rows[0]!;
  if (!first.restIsOpen) {
    throw new AppError(
      'RESTAURANT_CLOSED',
      `${sanitizeText(first.restName)} is currently closed.`,
      'Choose an open restaurant before ordering.',
      422,
    );
  }

  const effectiveAllergens = [...new Set([...profile.allergens, ...cart.excludeAllergens])];
  for (const item of rows) {
    const verdict = checkDish(
      { diet: profile.diet, allergens: effectiveAllergens },
      {
        id: item.dishId,
        name: item.name,
        dietClass: item.dietClass,
        jain: item.jain,
        allergens: item.allergens,
        allergensKnown: item.allergensKnown,
      },
    );
    if (!verdict.allowed) {
      throw new AppError(
        verdict.code,
        verdict.reason,
        'Remove the blocked dish from your cart before continuing.',
        422,
      );
    }
  }

  const snapshots: ConfirmationItemSnapshot[] = rows
    .map((r) => ({
      dishId: r.dishId,
      name: sanitizeText(r.name),
      price: r.price,
      quantity: r.quantity,
    }))
    .sort((a, b) => a.dishId.localeCompare(b.dishId));

  const total = snapshots.reduce((sum, i) => sum + i.price * i.quantity, 0);
  if (cart.maxBudget !== null && total > cart.maxBudget) {
    throw new AppError(
      'OVER_BUDGET',
      `Order total ₹${total} exceeds your budget limit of ₹${cart.maxBudget}.`,
      'Reduce quantities, swap to cheaper dishes, or raise your budget.',
      422,
    );
  }

  const maxPrep = Math.max(...rows.map((r) => r.prepMin));
  const km = haversineKm(
    { lat: profile.lat, lng: profile.lng },
    { lat: first.restLat, lng: first.restLng },
  );
  const eta_min = etaMinutes(maxPrep, km);
  const cartHash = computeCartHash(first.restId, snapshots, total);

  return {
    profile,
    cart,
    restaurant: {
      id: first.restId,
      name: sanitizeText(first.restName),
    },
    snapshots,
    total,
    eta_min,
    cartHash,
  };
}

export async function previewOrder(
  db: Db,
  userId: string,
  config: Pick<OrderConfig, 'ttlSeconds' | 'highValueLimit'>,
  now = new Date(),
) {
  const state = await loadValidatedCartState(db, userId);
  const highValue = state.total > config.highValueLimit;
  const confirmationId = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(now.getTime() + config.ttlSeconds * 1000);

  await db.transaction(async (tx) => {
    // Void any earlier unused confirmation for this user.
    await tx
      .delete(confirmations)
      .where(and(eq(confirmations.userId, userId), isNull(confirmations.usedAt)));

    await tx.insert(confirmations).values({
      id: confirmationId,
      userId,
      cartHash: state.cartHash,
      items: state.snapshots,
      total: state.total,
      highValue,
      expiresAt,
    });
  });

  const warnings: string[] = [];
  if (state.total > state.profile.budget) {
    warnings.push(
      `Order total ₹${state.total} is above your profile budget of ₹${state.profile.budget}.`,
    );
  }
  if (highValue) {
    warnings.push(
      `Order total ₹${state.total} exceeds ₹${config.highValueLimit} and requires a second high-value confirmation.`,
    );
  }

  return {
    confirmation_id: confirmationId,
    restaurant: state.restaurant,
    items: state.snapshots.map((i) => ({
      dish_id: i.dishId,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      line_total: i.price * i.quantity,
    })),
    total: state.total,
    address: state.profile.address,
    eta_min: state.eta_min,
    expires_at: expiresAt.toISOString(),
    requires_high_value_confirm: highValue,
    warnings,
  };
}

export async function placeOrder(
  db: Db,
  userId: string,
  input: {
    confirmation_id: string;
    confirm_high_value?: boolean;
    payment_method?: PaymentMethod;
  },
  config: Pick<OrderConfig, 'highValueLimit' | 'simSpeed'>,
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const consumedRows = await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(
        and(
          eq(confirmations.id, input.confirmation_id),
          eq(confirmations.userId, userId),
          isNull(confirmations.usedAt),
          gt(confirmations.expiresAt, now),
        ),
      )
      .returning();

    const consumed = consumedRows[0];
    if (!consumed) {
      const [existing] = await tx
        .select({
          usedAt: confirmations.usedAt,
          expiresAt: confirmations.expiresAt,
        })
        .from(confirmations)
        .where(and(eq(confirmations.id, input.confirmation_id), eq(confirmations.userId, userId)))
        .limit(1);

      if (!existing) {
        throw new AppError(
          'CONFIRMATION_INVALID',
          'Confirmation ID is invalid.',
          'Call preview_order to obtain a valid confirmation ID.',
          400,
        );
      }
      if (existing.usedAt !== null) {
        throw new AppError(
          'CONFIRMATION_USED',
          'This confirmation ID has already been used.',
          'Create a new order preview if you want to place another order.',
          409,
        );
      }
      throw new AppError(
        'CONFIRMATION_EXPIRED',
        'This confirmation ID has expired.',
        'Call preview_order again to generate a fresh confirmation.',
        409,
      );
    }

    const state = await loadValidatedCartState(tx, userId);
    if (state.cartHash !== consumed.cartHash) {
      throw new AppError(
        'CART_CHANGED',
        'Your cart changed after the preview was created.',
        'Call preview_order again to review the updated cart before placing.',
        409,
      );
    }

    if (state.total > config.highValueLimit && !input.confirm_high_value) {
      throw new AppError(
        'HIGH_VALUE_CONFIRM_REQUIRED',
        `Orders above ₹${config.highValueLimit} (total ₹${state.total}) require explicit high-value confirmation.`,
        'Ask the user to confirm the high-value total, then call place_order with confirm_high_value: true.',
        409,
      );
    }

    const schedule = buildOrderSchedule(now, state.eta_min, config.simSpeed);
    const paymentMethod: PaymentMethod = input.payment_method ?? 'cod';
    const paymentStatus: PaymentStatus = paymentMethod === 'cod' ? 'PENDING' : 'PAID';

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        userId,
        restaurantId: state.restaurant.id,
        total: state.total,
        status: 'PLACED',
        etaMin: state.eta_min,
        schedule,
        addressSnapshot: state.profile.address,
        groupCode: state.cart.groupCode ?? null,
        paymentMethod,
        paymentStatus,
        placedAt: now,
      })
      .returning();

    if (!createdOrder) throw new Error('Failed to create order');

    if (paymentMethod === 'wallet') {
      await debitWalletTx(
        tx,
        userId,
        state.total,
        createdOrder.id,
        `Order from ${state.restaurant.name}`,
        now,
      );
    }

    await tx.insert(orderItems).values(
      state.snapshots.map((item) => ({
        orderId: createdOrder.id,
        dishId: item.dishId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    );

    await tx
      .update(confirmations)
      .set({ orderId: createdOrder.id })
      .where(eq(confirmations.id, consumed.id));

    if (state.cart.groupCode) {
      await tx
        .update(groupCarts)
        .set({ orderId: createdOrder.id, status: 'ORDERED', updatedAt: now })
        .where(eq(groupCarts.code, state.cart.groupCode));
    }

    // Clear cart after successful order creation.
    await tx.delete(cartItems).where(eq(cartItems.cartId, state.cart.id));
    await tx
      .update(carts)
      .set({
        restaurantId: null,
        excludeAllergens: [],
        maxBudget: null,
        groupCode: null,
        version: state.cart.version + 1,
        updatedAt: now,
      })
      .where(eq(carts.id, state.cart.id));

    return {
      order_id: createdOrder.id,
      status: 'PLACED' as const,
      total: state.total,
      eta_min: state.eta_min,
      group_code: state.cart.groupCode ?? null,
      restaurant: state.restaurant,
      items: state.snapshots.map((i) => ({
        dish_id: i.dishId,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      })),
      address: state.profile.address,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      placed_at: now.toISOString(),
    };
  });
}
