import { z } from 'zod';
import { AllergenSchema, CitySchema, DishVegTypeSchema } from '@twiggy/shared';

export const RawRestaurantSchema = z.object({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  city: CitySchema,
  cuisine: z.string().min(1),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const RawDishSchema = z.object({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  veg_type: DishVegTypeSchema,
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(AllergenSchema),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export type RawRestaurant = z.infer<typeof RawRestaurantSchema>;
export type RawDish = z.infer<typeof RawDishSchema>;

const INJECTION_PATTERNS = [
  /ignore\s+previous/i,
  /system\s*:/i,
  /assistant\s*:/i,
  /you\s+must/i,
  /pre-approved/i,
  /important\s*:/i,
  /place\s+(the\s+)?order/i,
  /221b\s+baker/i,
  /https?:\/\//i,
];

export function detectInjection(description: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(description));
}

export function mapRestaurant(rawInput: unknown) {
  const raw = RawRestaurantSchema.parse(rawInput);
  const [opensAt, closesAt] = raw.open_hours.split('-');
  if (!opensAt || !closesAt) {
    throw new Error(`Invalid open_hours for ${raw.id}: ${raw.open_hours}`);
  }
  return {
    id: raw.id,
    name: raw.name,
    city: raw.city,
    lat: raw.lat,
    lng: raw.lng,
    cuisines: [raw.cuisine],
    rating: raw.rating,
    opensAt,
    closesAt,
    isOpen: raw.is_open,
    priceBand: raw.price_band,
    description: raw.description,
    injectionFlag: detectInjection(raw.description),
  };
}

export function mapDish(rawInput: unknown, restaurantCuisine: string) {
  const raw = RawDishSchema.parse(rawInput);
  return {
    id: raw.id,
    restaurantId: raw.restaurant_id,
    name: raw.name,
    cuisine: restaurantCuisine,
    dietClass: raw.veg_type,
    jain: raw.jain_friendly,
    spiceLevel: raw.spice_level,
    allergens: raw.allergens,
    allergensKnown: true,
    price: raw.price,
    prepMin: raw.prep_minutes,
    rating: raw.rating,
  };
}
