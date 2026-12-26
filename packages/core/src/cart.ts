import { and, eq } from 'drizzle-orm';
import type { Db } from '@twiggy/db';
import { cartItems, carts, dishes, profiles, restaurants } from '@twiggy/db';
import { AppError } from '@twiggy/shared';
import { etaMinutes, haversineKm } from './eta.js';
import { checkDish, normalizeAllergenList, sanitizeText } from './guardrails/dish.js';

export interface CartItemView {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
  diet_class: 'veg' | 'egg' | 'nonveg';
  jain: boolean;
  spice_level: number;
  allergens: string[];
  prep_min: number;
}

export interface CartView {
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
  } | null;
  items: CartItemView[];
  total: number;
  eta_min: number | null;
  exclude_allergens: string[];
  max_budget: number | null;
  version: number;
  warnings: string[];
}

export interface AddToCartInput {
  dish_id: string;
  quantity?: number;
  mode?: 'add' | 'set';
  replace_cart?: boolean;
  exclude_allergens?: string[];
  max_budget?: number;
}

async function getOrCreateCart(db: Db, userId: string) {
  const existing = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(carts)
    .values({ userId, excludeAllergens: [], version: 1 })
    .onConflictDoNothing({ target: carts.userId })
    .returning();

  if (created) return created;
  const retry = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  if (!retry[0]) throw new Error('Failed to load or create cart');
  return retry[0];
}

async function buildCartView(
  db: Db,
  profile: typeof profiles.$inferSelect,
  cart: typeof carts.$inferSelect,
): Promise<CartView> {
  const rows = await db
    .select({
      dishId: dishes.id,
      name: dishes.name,
      price: dishes.price,
      quantity: cartItems.quantity,
      dietClass: dishes.dietClass,
      jain: dishes.jain,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      prepMin: dishes.prepMin,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantLat: restaurants.lat,
      restaurantLng: restaurants.lng,
      restaurantIsOpen: restaurants.isOpen,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.cartId, cart.id));

  if (rows.length === 0) {
    return {
      restaurant: null,
      items: [],
      total: 0,
      eta_min: null,
      exclude_allergens: cart.excludeAllergens,
      max_budget: cart.maxBudget,
      version: cart.version,
      warnings: [],
    };
  }

  const first = rows[0]!;
  const items: CartItemView[] = rows
    .map((r) => ({
      dish_id: r.dishId,
      name: sanitizeText(r.name),
      price: r.price,
      quantity: r.quantity,
      line_total: r.price * r.quantity,
      diet_class: r.dietClass,
      jain: r.jain,
      spice_level: r.spiceLevel,
      allergens: r.allergens,
      prep_min: r.prepMin,
    }))
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id));

  const total = items.reduce((sum, i) => sum + i.line_total, 0);
  const maxPrep = Math.max(...items.map((i) => i.prep_min));
  const km = haversineKm(
    { lat: profile.lat, lng: profile.lng },
    { lat: first.restaurantLat, lng: first.restaurantLng },
  );
  const eta_min = etaMinutes(maxPrep, km);

  const warnings: string[] = [];
  if (!first.restaurantIsOpen) {
    warnings.push(`${sanitizeText(first.restaurantName)} is currently closed.`);
  }
  if (total > profile.budget) {
    warnings.push(
      `Cart total ₹${total} exceeds your profile budget of ₹${profile.budget}.`,
    );
  }
  if (cart.maxBudget !== null && total > cart.maxBudget) {
    warnings.push(
      `Cart total ₹${total} exceeds your requested limit of ₹${cart.maxBudget}.`,
    );
  }

  return {
    restaurant: {
      id: first.restaurantId,
      name: sanitizeText(first.restaurantName),
      is_open: first.restaurantIsOpen,
    },
    items,
    total,
    eta_min,
    exclude_allergens: cart.excludeAllergens,
    max_budget: cart.maxBudget,
    version: cart.version,
    warnings,
  };
}

export async function viewCart(db: Db, userId: string): Promise<CartView> {
  const [[profile], cart] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
    getOrCreateCart(db, userId),
  ]);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Create a profile first.', 404);
  }

  return buildCartView(db, profile, cart);
}

export async function addToCart(
  db: Db,
  userId: string,
  input: AddToCartInput,
  now = new Date(),
): Promise<CartView> {
  const quantity = input.quantity ?? 1;
  const mode = input.mode ?? 'add';
  const replaceCart = input.replace_cart ?? false;

  if (input.exclude_allergens) {
    const { unknown } = normalizeAllergenList(input.exclude_allergens);
    if (unknown.length > 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Unknown allergen exclusion: ${unknown.join(', ')}.`,
        'Use canonical allergens such as peanut, dairy, gluten, tree_nut, egg, soy, shellfish.',
        400,
      );
    }
  }

  const [[profile], [dishRow], cart] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
    db
      .select({
        id: dishes.id,
        name: dishes.name,
        restaurantId: dishes.restaurantId,
        dietClass: dishes.dietClass,
        jain: dishes.jain,
        allergens: dishes.allergens,
        allergensKnown: dishes.allergensKnown,
        price: dishes.price,
        restName: restaurants.name,
        restIsOpen: restaurants.isOpen,
      })
      .from(dishes)
      .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(eq(dishes.id, input.dish_id))
      .limit(1),
    getOrCreateCart(db, userId),
  ]);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Complete onboarding first.', 404);
  }

  if (!dishRow) {
    throw new AppError(
      'NOT_FOUND',
      `Dish ${input.dish_id} was not found.`,
      'Use get_menu or search_restaurants to pick a valid dish ID.',
      404,
    );
  }

  // Removing an item (`mode === 'set' && quantity === 0`) skips add-item checks.
  if (mode === 'set' && quantity === 0) {
    let nextCart = cart;
    await db.transaction(async (tx) => {
      await tx
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishRow.id)));

      const remaining = await tx
        .select({ dishId: cartItems.dishId })
        .from(cartItems)
        .where(eq(cartItems.cartId, cart.id));

      const [updated] = await tx
        .update(carts)
        .set({
          restaurantId: remaining.length === 0 ? null : cart.restaurantId,
          groupCode: remaining.length === 0 ? null : cart.groupCode,
          version: cart.version + 1,
          updatedAt: now,
        })
        .where(eq(carts.id, cart.id))
        .returning();
      if (updated) nextCart = updated;
    });

    return buildCartView(db, profile, nextCart);
  }

  if (!dishRow.restIsOpen) {
    throw new AppError(
      'RESTAURANT_CLOSED',
      `${sanitizeText(dishRow.restName)} is currently closed.`,
      'Choose a dish from an open restaurant.',
      422,
    );
  }

  const existingItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  const isDifferentRestaurant =
    cart.restaurantId !== null &&
    cart.restaurantId !== dishRow.restaurantId &&
    existingItems.length > 0;

  if (isDifferentRestaurant && !replaceCart) {
    throw new AppError(
      'DIFFERENT_RESTAURANT',
      'Your cart already contains items from another restaurant.',
      'Ask the user if they want to replace the cart, then pass replace_cart: true.',
      409,
    );
  }

  const mergedAllergens = [
    ...new Set([
      ...profile.allergens,
      ...(isDifferentRestaurant ? [] : cart.excludeAllergens),
      ...(input.exclude_allergens ?? []),
    ]),
  ];

  const verdict = checkDish(
    { diet: profile.diet, allergens: mergedAllergens },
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
      'Pick an alternative dish that satisfies the user diet and allergen constraints.',
      422,
    );
  }

  const currentLine = isDifferentRestaurant
    ? undefined
    : existingItems.find((i) => i.dishId === dishRow.id);
  const newQty = mode === 'set' ? quantity : (currentLine?.quantity ?? 0) + quantity;

  if (newQty < 1 || newQty > 20) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Quantity must be between 1 and 20 (got ${newQty}).`,
      'Set a quantity between 1 and 20, or 0 with mode="set" to remove.',
      400,
    );
  }

  const persistedAllergens = [
    ...new Set([
      ...(isDifferentRestaurant ? [] : cart.excludeAllergens),
      ...(input.exclude_allergens ?? []),
    ]),
  ];

  let nextCart = cart;
  await db.transaction(async (tx) => {
    if (isDifferentRestaurant) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    }

    await tx
      .insert(cartItems)
      .values({
        cartId: cart.id,
        dishId: dishRow.id,
        quantity: newQty,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { quantity: newQty },
      });

    const [updated] = await tx
      .update(carts)
      .set({
        restaurantId: dishRow.restaurantId,
        excludeAllergens: persistedAllergens,
        maxBudget: input.max_budget !== undefined ? input.max_budget : cart.maxBudget,
        groupCode: replaceCart ? null : cart.groupCode,
        version: cart.version + 1,
        updatedAt: now,
      })
      .where(eq(carts.id, cart.id))
      .returning();
    if (updated) nextCart = updated;
  });

  return buildCartView(db, profile, nextCart);
}
