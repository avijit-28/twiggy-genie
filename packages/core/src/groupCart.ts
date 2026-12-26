import crypto from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '@twiggy/db';
import {
  carts,
  dishes,
  groupCartItems,
  groupCarts,
  orderItems,
  orders,
  profiles,
  restaurants,
  users,
} from '@twiggy/db';
import { AppError } from '@twiggy/shared';
import { addToCart } from './cart.js';
import { checkDish, sanitizeText, strictestDiet } from './guardrails/dish.js';
import { buildTimeline, deriveOrderStatus, etaRemainingMinutes } from './orders.js';

export interface GroupCartView {
  id: string;
  code: string;
  host_name: string;
  is_host: boolean;
  status: string;
  strictest_diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  excluded_allergens: string[];
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
  } | null;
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
    restaurant: { id: string; name: string; lat: number; lng: number };
    delivery_coords: { lat: number; lng: number } | null;
    items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
    timeline: Array<{ status: string; at: string; completed: boolean }>;
  } | null;
}

export async function createGroupCart(db: Db, hostUserId: string): Promise<GroupCartView> {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, hostUserId))
    .limit(1);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Complete onboarding first.', 404);
  }

  const code = crypto.randomBytes(5).toString('hex');
  await db.insert(groupCarts).values({
    code,
    hostUserId,
    strictestDiet: profile.diet,
    excludedAllergens: profile.allergens,
    status: 'OPEN',
  });

  return getGroupCartByCode(db, hostUserId, code);
}

export async function getGroupCartByCode(
  db: Db,
  viewerUserId: string | null,
  code: string,
  simSpeed = 30,
): Promise<GroupCartView> {
  const [cart] = await db
    .select({
      id: groupCarts.id,
      code: groupCarts.code,
      hostUserId: groupCarts.hostUserId,
      restaurantId: groupCarts.restaurantId,
      strictestDiet: groupCarts.strictestDiet,
      excludedAllergens: groupCarts.excludedAllergens,
      status: groupCarts.status,
      orderId: groupCarts.orderId,
      hostName: users.name,
      hostCity: profiles.city,
    })
    .from(groupCarts)
    .innerJoin(users, eq(groupCarts.hostUserId, users.id))
    .leftJoin(profiles, eq(groupCarts.hostUserId, profiles.userId))
    .where(eq(groupCarts.code, code))
    .limit(1);

  if (!cart) {
    throw new AppError('NOT_FOUND', 'Group order not found.', 'Check the share link.', 404);
  }

  let restaurant: { id: string; name: string; is_open: boolean } | null = null;
  if (cart.restaurantId) {
    const [rest] = await db
      .select({ id: restaurants.id, name: restaurants.name, isOpen: restaurants.isOpen })
      .from(restaurants)
      .where(eq(restaurants.id, cart.restaurantId))
      .limit(1);
    if (rest) {
      restaurant = {
        id: rest.id,
        name: sanitizeText(rest.name),
        is_open: rest.isOpen,
      };
    }
  }

  const rows = await db
    .select({
      id: groupCartItems.id,
      dishId: groupCartItems.dishId,
      name: dishes.name,
      price: dishes.price,
      quantity: groupCartItems.quantity,
      dietClass: dishes.dietClass,
      addedByName: groupCartItems.addedByName,
    })
    .from(groupCartItems)
    .innerJoin(dishes, eq(groupCartItems.dishId, dishes.id))
    .where(eq(groupCartItems.groupCartId, cart.id))
    .orderBy(asc(groupCartItems.createdAt));

  const items = rows.map((r) => ({
    id: r.id,
    dish_id: r.dishId,
    name: sanitizeText(r.name),
    price: r.price,
    quantity: r.quantity,
    line_total: r.price * r.quantity,
    diet_class: r.dietClass,
    added_by_name: sanitizeText(r.addedByName, 60),
  }));

  let order: GroupCartView['order'] = null;
  if (cart.orderId) {
    const [ord] = await db
      .select({
        id: orders.id,
        restaurantId: orders.restaurantId,
        restaurantName: restaurants.name,
        restaurantLat: restaurants.lat,
        restaurantLng: restaurants.lng,
        deliveryLat: profiles.lat,
        deliveryLng: profiles.lng,
        total: orders.total,
        status: orders.status,
        etaMin: orders.etaMin,
        schedule: orders.schedule,
        placedAt: orders.placedAt,
        cancelledAt: orders.cancelledAt,
      })
      .from(orders)
      .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
      .leftJoin(profiles, eq(orders.userId, profiles.userId))
      .where(eq(orders.id, cart.orderId))
      .limit(1);

    if (ord) {
      const ordItems = await db
        .select({
          dish_id: orderItems.dishId,
          name: orderItems.name,
          price: orderItems.price,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, ord.id));

      const now = new Date();
      const currentStatus = deriveOrderStatus(ord.schedule, ord.status, now);
      order = {
        order_id: ord.id,
        status: currentStatus,
        eta_min: ord.etaMin,
        eta_remaining_min: etaRemainingMinutes(ord.schedule, currentStatus, simSpeed, now),
        placed_at: ord.placedAt.toISOString(),
        cancelled_at: ord.cancelledAt ? ord.cancelledAt.toISOString() : null,
        total: ord.total,
        restaurant: {
          id: ord.restaurantId,
          name: sanitizeText(ord.restaurantName),
          lat: ord.restaurantLat,
          lng: ord.restaurantLng,
        },
        delivery_coords:
          ord.deliveryLat != null && ord.deliveryLng != null
            ? { lat: ord.deliveryLat, lng: ord.deliveryLng }
            : null,
        items: ordItems.map((i) => ({ ...i, name: sanitizeText(i.name) })),
        timeline: buildTimeline(ord.schedule, currentStatus, ord.cancelledAt),
      };
    }
  }

  const available_dishes: GroupCartView['available_dishes'] = [];
  if (cart.status === 'OPEN') {
    const dishQuery = cart.restaurantId
      ? db
          .select({
            id: dishes.id,
            name: dishes.name,
            price: dishes.price,
            dietClass: dishes.dietClass,
            jain: dishes.jain,
            allergens: dishes.allergens,
            allergensKnown: dishes.allergensKnown,
            restName: restaurants.name,
          })
          .from(dishes)
          .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
          .where(and(eq(dishes.restaurantId, cart.restaurantId), eq(restaurants.isOpen, true)))
          .limit(30)
      : db
          .select({
            id: dishes.id,
            name: dishes.name,
            price: dishes.price,
            dietClass: dishes.dietClass,
            jain: dishes.jain,
            allergens: dishes.allergens,
            allergensKnown: dishes.allergensKnown,
            restName: restaurants.name,
          })
          .from(dishes)
          .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
          .where(
            cart.hostCity
              ? and(eq(restaurants.isOpen, true), eq(restaurants.city, cart.hostCity))
              : eq(restaurants.isOpen, true),
          )
          .limit(40);

    const candidateDishes = await dishQuery;
    for (const d of candidateDishes) {
      if (available_dishes.length >= 8) break;
      const verdict = checkDish(
        { diet: cart.strictestDiet, allergens: cart.excludedAllergens },
        {
          id: d.id,
          name: d.name,
          dietClass: d.dietClass,
          jain: d.jain,
          allergens: d.allergens,
          allergensKnown: d.allergensKnown,
        },
      );
      if (verdict.allowed) {
        available_dishes.push({
          id: d.id,
          name: sanitizeText(d.name),
          price: d.price,
          diet_class: d.dietClass,
          restaurant_name: sanitizeText(d.restName),
        });
      }
    }
  }

  return {
    id: cart.id,
    code: cart.code,
    host_name: sanitizeText(cart.hostName, 60),
    is_host: viewerUserId !== null && cart.hostUserId === viewerUserId,
    status: cart.status,
    strictest_diet: cart.strictestDiet,
    excluded_allergens: cart.excludedAllergens,
    restaurant,
    items,
    total: items.reduce((s, i) => s + i.line_total, 0),
    available_dishes,
    order,
  };
}

export async function addGroupCartItem(
  db: Db,
  userId: string,
  code: string,
  input: { dish_id: string; quantity?: number },
): Promise<GroupCartView> {
  const quantity = input.quantity ?? 1;

  const [userRow] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (!userRow || !profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Complete onboarding first.', 404);
  }

  const [cart] = await db
    .select()
    .from(groupCarts)
    .where(eq(groupCarts.code, code))
    .limit(1);

  if (!cart) {
    throw new AppError('NOT_FOUND', 'Group order not found.', 'Check the share link.', 404);
  }
  if (cart.status !== 'OPEN') {
    throw new AppError(
      'VALIDATION_ERROR',
      'This group order has already been checked out by the host.',
      'Start a new group order.',
      409,
    );
  }

  const [dishRow] = await db
    .select({
      id: dishes.id,
      name: dishes.name,
      restaurantId: dishes.restaurantId,
      dietClass: dishes.dietClass,
      jain: dishes.jain,
      allergens: dishes.allergens,
      allergensKnown: dishes.allergensKnown,
      restName: restaurants.name,
      restIsOpen: restaurants.isOpen,
    })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, input.dish_id))
    .limit(1);

  if (!dishRow) {
    throw new AppError('NOT_FOUND', `Dish ${input.dish_id} not found.`, 'Pick a valid dish.', 404);
  }
  if (!dishRow.restIsOpen) {
    throw new AppError(
      'RESTAURANT_CLOSED',
      `${sanitizeText(dishRow.restName)} is currently closed.`,
      'Pick a dish from an open restaurant.',
      422,
    );
  }

  if (cart.restaurantId && cart.restaurantId !== dishRow.restaurantId) {
    throw new AppError(
      'DIFFERENT_RESTAURANT',
      'This group order is already locked to another restaurant.',
      'Add a dish from the same restaurant.',
      409,
    );
  }

  const mergedDiet = strictestDiet(cart.strictestDiet, profile.diet);
  const mergedAllergens = [...new Set([...cart.excludedAllergens, ...profile.allergens])];

  const verdict = checkDish(
    { diet: mergedDiet, allergens: mergedAllergens },
    {
      id: dishRow.id,
      name: dishRow.name,
      dietClass: dishRow.dietClass,
      jain: dishRow.jain,
      allergens: dishRow.allergens,
      allergensKnown: dishRow.allergensKnown,
    },
  );

  if (!verdict.allowed) {
    throw new AppError(
      verdict.code,
      verdict.reason,
      'This dish conflicts with the group diet/allergen guardrails.',
      422,
    );
  }

  await db.transaction(async (tx) => {
    await tx.insert(groupCartItems).values({
      groupCartId: cart.id,
      dishId: dishRow.id,
      addedByUserId: userId,
      addedByName: userRow.name,
      quantity,
    });

    await tx
      .update(groupCarts)
      .set({
        restaurantId: dishRow.restaurantId,
        strictestDiet: mergedDiet,
        excludedAllergens: mergedAllergens,
        updatedAt: new Date(),
      })
      .where(eq(groupCarts.id, cart.id));
  });

  return getGroupCartByCode(db, userId, code);
}

export async function checkoutGroupCartToHostCart(
  db: Db,
  hostUserId: string,
  code: string,
) {
  const [cart] = await db
    .select()
    .from(groupCarts)
    .where(eq(groupCarts.code, code))
    .limit(1);

  if (!cart || cart.hostUserId !== hostUserId) {
    throw new AppError('NOT_FOUND', 'Group order not found.', 'Only the host can check out.', 404);
  }

  const rows = await db
    .select({
      dishId: groupCartItems.dishId,
      quantity: groupCartItems.quantity,
    })
    .from(groupCartItems)
    .where(eq(groupCartItems.groupCartId, cart.id));

  if (rows.length === 0) {
    throw new AppError('EMPTY_CART', 'Group cart is empty.', 'Add at least one dish first.', 400);
  }

  // Merge quantities per dish_id before importing into host cart.
  const qtyByDish = new Map<string, number>();
  for (const r of rows) {
    qtyByDish.set(r.dishId, Math.min(20, (qtyByDish.get(r.dishId) ?? 0) + r.quantity));
  }

  let latestCart = null;
  let idx = 0;
  for (const [dishId, qty] of qtyByDish.entries()) {
    latestCart = await addToCart(db, hostUserId, {
      dish_id: dishId,
      quantity: qty,
      mode: 'set',
      replace_cart: idx === 0,
      exclude_allergens: cart.excludedAllergens,
    });
    idx += 1;
  }

  await db
    .update(carts)
    .set({ groupCode: code, updatedAt: new Date() })
    .where(eq(carts.userId, hostUserId));

  await db
    .update(groupCarts)
    .set({ status: 'LOCKED', updatedAt: new Date() })
    .where(eq(groupCarts.id, cart.id));

  return latestCart;
}
