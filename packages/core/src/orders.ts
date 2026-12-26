import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db, OrderSchedule } from '@twiggy/db';
import { orderItems, orders, profiles, restaurants } from '@twiggy/db';
import { AppError, type OrderStatus, type PaymentMethod, type PaymentStatus } from '@twiggy/shared';
import { sanitizeText } from './guardrails/dish.js';
import { refundWalletTx } from './wallet.js';

const ACTIVE_STEPS: Exclude<OrderStatus, 'CANCELLED'>[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function buildOrderSchedule(
  placedAt: Date,
  etaMin: number,
  simSpeed: number,
): OrderSchedule {
  const safeSpeed = Math.max(0.1, simSpeed);
  const totalRealMs = Math.max(4000, ((etaMin * 60) / safeSpeed) * 1000);
  const at = (fraction: number) =>
    new Date(placedAt.getTime() + Math.round(totalRealMs * fraction)).toISOString();

  return {
    PLACED: placedAt.toISOString(),
    ACCEPTED: at(0.1),
    PREPARING: at(0.25),
    OUT_FOR_DELIVERY: at(0.65),
    DELIVERED: at(1.0),
  };
}

export function deriveOrderStatus(
  schedule: OrderSchedule,
  storedStatus: string,
  now = new Date(),
): OrderStatus {
  if (storedStatus === 'CANCELLED') {
    return 'CANCELLED';
  }
  const t = now.getTime();
  if (t >= new Date(schedule.DELIVERED).getTime()) return 'DELIVERED';
  if (t >= new Date(schedule.OUT_FOR_DELIVERY).getTime()) return 'OUT_FOR_DELIVERY';
  if (t >= new Date(schedule.PREPARING).getTime()) return 'PREPARING';
  if (t >= new Date(schedule.ACCEPTED).getTime()) return 'ACCEPTED';
  return 'PLACED';
}

export function etaRemainingMinutes(
  schedule: OrderSchedule,
  status: OrderStatus,
  simSpeed: number,
  now = new Date(),
): number {
  if (status === 'DELIVERED' || status === 'CANCELLED') return 0;
  const remainingRealMs = Math.max(0, new Date(schedule.DELIVERED).getTime() - now.getTime());
  const simSeconds = (remainingRealMs / 1000) * Math.max(0.1, simSpeed);
  return Math.max(1, Math.ceil(simSeconds / 60));
}

export function buildTimeline(
  schedule: OrderSchedule,
  status: OrderStatus,
  cancelledAt: Date | null,
) {
  if (status === 'CANCELLED') {
    return [
      { status: 'PLACED', at: schedule.PLACED, completed: true },
      {
        status: 'CANCELLED',
        at: (cancelledAt ?? new Date()).toISOString(),
        completed: true,
      },
    ];
  }
  const currentIdx = ACTIVE_STEPS.indexOf(status);
  return ACTIVE_STEPS.map((step, idx) => ({
    status: step,
    at: schedule[step],
    completed: idx <= currentIdx,
  }));
}

export async function getOrder(
  db: Db,
  userId: string,
  orderId: string,
  simSpeed = 30,
  now = new Date(),
) {
  const [row] = await db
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
      addressSnapshot: orders.addressSnapshot,
      groupCode: orders.groupCode,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      placedAt: orders.placedAt,
      cancelledAt: orders.cancelledAt,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .leftJoin(profiles, eq(orders.userId, profiles.userId))
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  if (!row) {
    throw new AppError(
      'NOT_FOUND',
      'Order not found.',
      'Check the order ID and make sure it belongs to your account.',
      404,
    );
  }

  const items = await db
    .select({
      dish_id: orderItems.dishId,
      name: orderItems.name,
      price: orderItems.price,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, row.id));

  const currentStatus = deriveOrderStatus(row.schedule, row.status, now);

  return {
    order_id: row.id,
    restaurant: {
      id: row.restaurantId,
      name: sanitizeText(row.restaurantName),
      lat: row.restaurantLat,
      lng: row.restaurantLng,
    },
    delivery_coords:
      row.deliveryLat != null && row.deliveryLng != null
        ? { lat: row.deliveryLat, lng: row.deliveryLng }
        : null,
    items: items.map((i) => ({ ...i, name: sanitizeText(i.name) })),
    total: row.total,
    status: currentStatus,
    eta_min: row.etaMin,
    eta_remaining_min: etaRemainingMinutes(row.schedule, currentStatus, simSpeed, now),
    address: row.addressSnapshot,
    group_code: row.groupCode ?? null,
    payment_method: row.paymentMethod as PaymentMethod,
    payment_status: row.paymentStatus as PaymentStatus,
    placed_at: row.placedAt.toISOString(),
    cancelled_at: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    timeline: buildTimeline(row.schedule, currentStatus, row.cancelledAt),
    can_cancel: currentStatus === 'PLACED' || currentStatus === 'ACCEPTED',
  };
}

export async function listOrders(db: Db, userId: string, simSpeed = 30, now = new Date()) {
  const rows = await db
    .select({
      id: orders.id,
      restaurantId: orders.restaurantId,
      restaurantName: restaurants.name,
      total: orders.total,
      status: orders.status,
      etaMin: orders.etaMin,
      schedule: orders.schedule,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      placedAt: orders.placedAt,
      cancelledAt: orders.cancelledAt,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(50);

  return rows.map((row) => {
    const currentStatus = deriveOrderStatus(row.schedule, row.status, now);
    return {
      order_id: row.id,
      restaurant: {
        id: row.restaurantId,
        name: sanitizeText(row.restaurantName),
      },
      total: row.total,
      status: currentStatus,
      eta_min: row.etaMin,
      eta_remaining_min: etaRemainingMinutes(row.schedule, currentStatus, simSpeed, now),
      payment_method: row.paymentMethod as PaymentMethod,
      payment_status: row.paymentStatus as PaymentStatus,
      placed_at: row.placedAt.toISOString(),
      can_cancel: currentStatus === 'PLACED' || currentStatus === 'ACCEPTED',
    };
  });
}

export async function cancelOrder(
  db: Db,
  userId: string,
  orderId: string,
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!row) {
      throw new AppError(
        'NOT_FOUND',
        'Order not found.',
        'Check the order ID and try again.',
        404,
      );
    }

    const currentStatus = deriveOrderStatus(row.schedule, row.status, now);
    if (currentStatus !== 'PLACED' && currentStatus !== 'ACCEPTED') {
      throw new AppError(
        'NOT_CANCELLABLE',
        `Order cannot be cancelled while in ${currentStatus} status.`,
        'Orders can only be cancelled while PLACED or ACCEPTED.',
        409,
      );
    }

    const nextPaymentStatus: PaymentStatus =
      row.paymentStatus === 'PAID' ? 'REFUNDED' : (row.paymentStatus as PaymentStatus);
    const refundedAmount = row.paymentStatus === 'PAID' ? row.total : 0;

    if (refundedAmount > 0) {
      await refundWalletTx(
        tx,
        userId,
        refundedAmount,
        row.id,
        'Refund for cancelled order',
        now,
      );
    }

    await tx
      .update(orders)
      .set({
        status: 'CANCELLED',
        paymentStatus: nextPaymentStatus,
        cancelledAt: now,
      })
      .where(and(eq(orders.id, row.id), eq(orders.userId, userId)));

    return {
      order_id: row.id,
      status: 'CANCELLED' as const,
      payment_status: nextPaymentStatus,
      refunded_amount: refundedAmount,
      cancelled_at: now.toISOString(),
    };
  });
}

const ACTIVE_NON_TERMINAL = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY'];

export async function advanceActiveOrders(db: Db, now = new Date()) {
  const activeOrders = await db
    .select({
      id: orders.id,
      userId: orders.userId,
      status: orders.status,
      schedule: orders.schedule,
    })
    .from(orders)
    .where(inArray(orders.status, ACTIVE_NON_TERMINAL));

  const transitions: Array<{
    orderId: string;
    userId: string;
    status: OrderStatus;
    at: string;
  }> = [];

  for (const row of activeOrders) {
    const nextStatus = deriveOrderStatus(row.schedule, row.status, now);
    if (nextStatus !== row.status) {
      await db
        .update(orders)
        .set({ status: nextStatus })
        .where(and(eq(orders.id, row.id), eq(orders.status, row.status)));

      transitions.push({
        orderId: row.id,
        userId: row.userId,
        status: nextStatus,
        at: now.toISOString(),
      });
    }
  }

  return transitions;
}

export interface UsualOrderSummary {
  restaurant_id: string;
  restaurant_name: string;
  order_count: number;
  last_ordered_at: string;
  items: Array<{
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  total: number;
}

export async function getUsualOrders(
  db: Db,
  userId: string,
  limit = 3,
): Promise<UsualOrderSummary[]> {
  const [profile] = await db
    .select({ city: profiles.city })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  const pastOrders = await db
    .select({
      id: orders.id,
      restaurantId: orders.restaurantId,
      restaurantName: restaurants.name,
      placedAt: orders.placedAt,
      status: orders.status,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(
      profile
        ? and(eq(orders.userId, userId), eq(restaurants.city, profile.city))
        : eq(orders.userId, userId),
    )
    .orderBy(desc(orders.placedAt))
    .limit(30);

  const validOrders = pastOrders.filter((o) => o.status !== 'CANCELLED');
  if (validOrders.length === 0) return [];

  const orderIds = validOrders.map((o) => o.id);
  const allItems = await db
    .select({
      orderId: orderItems.orderId,
      dishId: orderItems.dishId,
      name: orderItems.name,
      price: orderItems.price,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<string, typeof allItems>();
  for (const item of allItems) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  // Group by restaurant + canonical item signature to find the most frequent cart (tie: newest).
  const bySignature = new Map<
    string,
    {
      restaurantId: string;
      restaurantName: string;
      count: number;
      newestAt: Date;
      items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
    }
  >();

  for (const ord of validOrders) {
    const items = (itemsByOrder.get(ord.id) ?? [])
      .map((i) => ({
        dish_id: i.dishId,
        name: sanitizeText(i.name),
        price: i.price,
        quantity: i.quantity,
      }))
      .sort((a, b) => a.dish_id.localeCompare(b.dish_id));
    if (items.length === 0) continue;

    const sig = `${ord.restaurantId}|${items.map((i) => `${i.dish_id}:${i.quantity}`).join(',')}`;
    const existing = bySignature.get(sig);
    if (existing) {
      existing.count += 1;
      if (ord.placedAt > existing.newestAt) {
        existing.newestAt = ord.placedAt;
      }
    } else {
      bySignature.set(sig, {
        restaurantId: ord.restaurantId,
        restaurantName: sanitizeText(ord.restaurantName),
        count: 1,
        newestAt: ord.placedAt,
        items,
      });
    }
  }

  return [...bySignature.values()]
    .sort((a, b) => b.count - a.count || b.newestAt.getTime() - a.newestAt.getTime())
    .slice(0, limit)
    .map((entry) => ({
      restaurant_id: entry.restaurantId,
      restaurant_name: entry.restaurantName,
      order_count: entry.count,
      last_ordered_at: entry.newestAt.toISOString(),
      items: entry.items,
      total: entry.items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    }));
}
