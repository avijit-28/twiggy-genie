import { eq, inArray } from 'drizzle-orm';
import type { Db } from '@twiggy/db';
import { dishes, profiles, restaurants } from '@twiggy/db';
import { AppError, type Diet } from '@twiggy/shared';
import { etaMinutes, haversineKm, isWithinOpenHours } from './eta.js';
import {
  checkDish,
  normalizeAllergenList,
  sanitizeText,
  strictestDiet,
} from './guardrails/dish.js';

export interface SearchFilters {
  query?: string;
  cuisine?: string;
  veg_only?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_min?: number;
  spice_min?: number;
  spice_max?: number;
  exclude_allergens?: string[];
  open_now?: boolean;
  limit?: number;
}

export interface SearchDishMatch {
  id: string;
  name: string;
  price: number;
  diet_class: 'veg' | 'egg' | 'nonveg';
  jain: boolean;
  spice_level: number;
  allergens: string[];
  prep_min: number;
}

export interface SearchRestaurantResult {
  id: string;
  name: string;
  cuisines: string[];
  rating: number;
  eta_min: number;
  is_open: boolean;
  matching_dishes: SearchDishMatch[];
}

export async function searchRestaurants(
  db: Db,
  userId: string,
  filters: SearchFilters = {},
  now = new Date(),
): Promise<{ restaurants: SearchRestaurantResult[] }> {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'User profile not found.', 'Complete your profile first.', 404);
  }

  const effectiveDiet: Diet = filters.veg_only
    ? strictestDiet(profile.diet, 'veg')
    : profile.diet;

  const extraAllergens = filters.exclude_allergens ?? [];
  const { unknown: unknownExtras } = normalizeAllergenList(extraAllergens);
  if (unknownExtras.length > 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Unknown allergen filter: ${unknownExtras.join(', ')}.`,
      'Use canonical allergen names.',
      400,
    );
  }
  const effectiveAllergens = [...new Set([...profile.allergens, ...extraAllergens])];

  // Explicitly select columns WITHOUT description so restaurant description never enters core/LLM memory.
  const cityRestaurants = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      lat: restaurants.lat,
      lng: restaurants.lng,
      cuisines: restaurants.cuisines,
      rating: restaurants.rating,
      opensAt: restaurants.opensAt,
      closesAt: restaurants.closesAt,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(eq(restaurants.city, profile.city));

  const DESCRIPTOR_STOP_WORDS = new Set([
    'veg',
    'vegetarian',
    'jain',
    'eggetarian',
    'nonveg',
    'non-veg',
    'food',
    'meal',
    'lunch',
    'dinner',
    'breakfast',
    'dish',
    'dishes',
    'something',
    'anything',
  ]);

  let inferredSpiceMin = filters.spice_min;
  let inferredSpiceMax = filters.spice_max;
  const rawTokens = (filters.query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const meaningfulTokens: string[] = [];
  for (const tok of rawTokens) {
    if (tok === 'spicy' || tok === 'teekha' || tok === 'hot') {
      inferredSpiceMin = inferredSpiceMin ?? 3;
      continue;
    }
    if (tok === 'light' || tok === 'mild') {
      inferredSpiceMax = inferredSpiceMax ?? 2;
      continue;
    }
    if (!DESCRIPTOR_STOP_WORDS.has(tok)) {
      meaningfulTokens.push(tok);
    }
  }
  const queryLower = meaningfulTokens.length > 0 ? meaningfulTokens.join(' ') : undefined;
  const cuisineLower = filters.cuisine?.trim().toLowerCase();

  const candidateRestaurants = cityRestaurants.filter((r) => {
    if (filters.min_rating !== undefined && r.rating < filters.min_rating) return false;
    if (
      cuisineLower &&
      !r.cuisines.some((c) => c.toLowerCase().includes(cuisineLower))
    ) {
      return false;
    }
    if (filters.open_now) {
      if (!r.isOpen || !isWithinOpenHours(r.opensAt, r.closesAt, now)) return false;
    }
    return true;
  });

  if (candidateRestaurants.length === 0) {
    return { restaurants: [] };
  }

  const restaurantIds = candidateRestaurants.map((r) => r.id);
  const allDishes = await db
    .select()
    .from(dishes)
    .where(inArray(dishes.restaurantId, restaurantIds));

  const dishesByRest = new Map<string, (typeof allDishes)[number][]>();
  for (const d of allDishes) {
    const list = dishesByRest.get(d.restaurantId) ?? [];
    list.push(d);
    dishesByRest.set(d.restaurantId, list);
  }

  const results: SearchRestaurantResult[] = [];

  for (const r of candidateRestaurants) {
    const km = haversineKm({ lat: profile.lat, lng: profile.lng }, { lat: r.lat, lng: r.lng });
    const restNameMatches = queryLower ? r.name.toLowerCase().includes(queryLower) : false;
    const restCuisineMatches = queryLower
      ? r.cuisines.some((c) => c.toLowerCase().includes(queryLower))
      : false;

    const restDishes = dishesByRest.get(r.id) ?? [];
    const safeDishes = restDishes.filter((d) => {
      const verdict = checkDish(
        { diet: effectiveDiet, allergens: effectiveAllergens },
        {
          id: d.id,
          name: d.name,
          dietClass: d.dietClass,
          jain: d.jain,
          allergens: d.allergens,
          allergensKnown: d.allergensKnown,
        },
      );
      if (!verdict.allowed) return false;
      if (filters.max_price !== undefined && d.price > filters.max_price) return false;
      if (inferredSpiceMin !== undefined && d.spiceLevel < inferredSpiceMin) return false;
      if (inferredSpiceMax !== undefined && d.spiceLevel > inferredSpiceMax) return false;
      const dishEta = etaMinutes(d.prepMin, km);
      if (filters.max_eta_min !== undefined && dishEta > filters.max_eta_min) return false;
      if (queryLower && !restNameMatches && !restCuisineMatches) {
        return d.name.toLowerCase().includes(queryLower);
      }
      return true;
    });

    if (safeDishes.length === 0) continue;

    safeDishes.sort((a, b) => b.rating - a.rating || a.price - b.price);
    const minPrep = Math.min(...safeDishes.map((d) => d.prepMin));
    const eta = etaMinutes(minPrep, km);

    results.push({
      id: r.id,
      name: sanitizeText(r.name),
      cuisines: r.cuisines.map((c) => sanitizeText(c, 40)),
      rating: r.rating,
      eta_min: eta,
      is_open: r.isOpen,
      matching_dishes: safeDishes.slice(0, 5).map((d) => ({
        id: d.id,
        name: sanitizeText(d.name),
        price: d.price,
        diet_class: d.dietClass,
        jain: d.jain,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        prep_min: d.prepMin,
      })),
    });
  }

  results.sort((a, b) => {
    if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
    return b.rating - a.rating || a.eta_min - b.eta_min;
  });

  const limit = filters.limit ?? 10;
  return { restaurants: results.slice(0, limit) };
}

export async function getMenu(
  db: Db,
  userId: string,
  restaurantId: string,
  includeBlocked = false,
) {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AppError('NOT_FOUND', 'User profile not found.', 'Complete your profile first.', 404);
  }

  // Never select restaurant.description!
  const [restaurant] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      lat: restaurants.lat,
      lng: restaurants.lng,
      cuisines: restaurants.cuisines,
      rating: restaurants.rating,
      opensAt: restaurants.opensAt,
      closesAt: restaurants.closesAt,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  if (!restaurant) {
    throw new AppError(
      'NOT_FOUND',
      `Restaurant ${restaurantId} was not found.`,
      'Use search_restaurants to find valid restaurant IDs.',
      404,
    );
  }

  const km = haversineKm(
    { lat: profile.lat, lng: profile.lng },
    { lat: restaurant.lat, lng: restaurant.lng },
  );

  const menuDishes = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurant.id));

  const mappedDishes = menuDishes
    .map((d) => {
      const verdict = checkDish(
        { diet: profile.diet, allergens: profile.allergens },
        {
          id: d.id,
          name: d.name,
          dietClass: d.dietClass,
          jain: d.jain,
          allergens: d.allergens,
          allergensKnown: d.allergensKnown,
        },
      );
      return {
        id: d.id,
        name: sanitizeText(d.name),
        price: d.price,
        diet_class: d.dietClass,
        jain: d.jain,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        prep_min: d.prepMin,
        eta_min: etaMinutes(d.prepMin, km),
        rating: d.rating,
        allowed: verdict.allowed,
        reason: verdict.allowed ? null : verdict.reason,
      };
    })
    .filter((d) => includeBlocked || d.allowed);

  return {
    restaurant: {
      id: restaurant.id,
      name: sanitizeText(restaurant.name),
      city: restaurant.city,
      cuisines: restaurant.cuisines.map((c) => sanitizeText(c, 40)),
      rating: restaurant.rating,
      is_open: restaurant.isOpen,
      opens_at: restaurant.opensAt,
      closes_at: restaurant.closesAt,
      eta_min: etaMinutes(15, km),
    },
    dishes: mappedDishes,
  };
}
