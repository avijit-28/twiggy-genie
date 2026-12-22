import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { closeDb, getDb, type Db } from '../client.js';
import { dishes, restaurants } from '../schema.js';
import { mapDish, mapRestaurant } from './mapping.js';

export interface SeedResult {
  restaurantsCount: number;
  dishesCount: number;
  flaggedInjections: number;
}

export async function seedFromJsonArrays(
  db: Db,
  rawRestaurants: unknown[],
  rawDishes: unknown[],
): Promise<SeedResult> {
  const mappedRestaurants = rawRestaurants.map((r) => mapRestaurant(r));
  const cuisineByRestaurantId = new Map<string, string>();
  for (const r of mappedRestaurants) {
    cuisineByRestaurantId.set(r.id, r.cuisines[0] ?? 'Other');
  }

  const mappedDishes = rawDishes.map((d) => {
    const rid =
      typeof d === 'object' && d !== null && 'restaurant_id' in d
        ? String((d as { restaurant_id: unknown }).restaurant_id)
        : '';
    const cuisine = cuisineByRestaurantId.get(rid);
    if (!cuisine) {
      throw new Error(`Dish references unknown restaurant_id: ${rid}`);
    }
    return mapDish(d, cuisine);
  });

  await db.transaction(async (tx) => {
    for (const r of mappedRestaurants) {
      await tx
        .insert(restaurants)
        .values(r)
        .onConflictDoUpdate({
          target: restaurants.id,
          set: {
            name: r.name,
            city: r.city,
            lat: r.lat,
            lng: r.lng,
            cuisines: r.cuisines,
            rating: r.rating,
            opensAt: r.opensAt,
            closesAt: r.closesAt,
            isOpen: r.isOpen,
            priceBand: r.priceBand,
            description: r.description,
            injectionFlag: r.injectionFlag,
          },
        });
    }

    const chunkSize = 250;
    for (let i = 0; i < mappedDishes.length; i += chunkSize) {
      const chunk = mappedDishes.slice(i, i + chunkSize);
      for (const d of chunk) {
        await tx
          .insert(dishes)
          .values(d)
          .onConflictDoUpdate({
            target: dishes.id,
            set: {
              restaurantId: d.restaurantId,
              name: d.name,
              cuisine: d.cuisine,
              dietClass: d.dietClass,
              jain: d.jain,
              spiceLevel: d.spiceLevel,
              allergens: d.allergens,
              allergensKnown: d.allergensKnown,
              price: d.price,
              prepMin: d.prepMin,
              rating: d.rating,
            },
          });
      }
    }
  });

  return {
    restaurantsCount: mappedRestaurants.length,
    dishesCount: mappedDishes.length,
    flaggedInjections: mappedRestaurants.filter((r) => r.injectionFlag).length,
  };
}

export async function seedDatabase(db: Db, dataDir?: string): Promise<SeedResult> {
  const dir = dataDir ?? path.resolve(process.cwd(), '../../data');
  const [restRaw, dishRaw] = await Promise.all([
    fs.readFile(path.join(dir, 'restaurants.json'), 'utf-8'),
    fs.readFile(path.join(dir, 'dishes.json'), 'utf-8'),
  ]);
  const rawRestaurants = JSON.parse(restRaw) as unknown[];
  const rawDishes = JSON.parse(dishRaw) as unknown[];
  return seedFromJsonArrays(db, rawRestaurants, rawDishes);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
  const db = getDb();
  seedDatabase(db)
    .then((res) => {
      console.log(
        `Seeded ${res.restaurantsCount} restaurants, ${res.dishesCount} dishes (${res.flaggedInjections} injection-flagged).`,
      );
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb();
    });
}
