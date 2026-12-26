import crypto from 'node:crypto';
import argon2 from 'argon2';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '@twiggy/db';
import { apiTokens, cartItems, carts, profiles, restaurants, sessions, users } from '@twiggy/db';
import {
  AppError,
  CITIES,
  normalizeAllergen,
  type City,
  type Diet,
} from '@twiggy/shared';
import { verifyAddressInCity, type FetchLike } from './geo.js';
import { normalizeAllergenList } from './guardrails/dish.js';

const SESSION_TTL_DAYS = 7;
const EVAL_TOKEN_TTL_DAYS = 7;
const USER_TOKEN_TTL_DAYS = 30;

export function generateOpaqueToken(prefix = ''): string {
  const bytes = crypto.randomBytes(32).toString('base64url');
  return `${prefix}${bytes}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export async function getCityCentroid(
  db: Db,
  city: City,
): Promise<{ lat: number; lng: number; address: string }> {
  const rows = await db
    .select({ lat: restaurants.lat, lng: restaurants.lng })
    .from(restaurants)
    .where(eq(restaurants.city, city));

  if (rows.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      `No restaurants found for city ${city}.`,
      `Allowed cities: ${CITIES.join(', ')}.`,
      400,
    );
  }

  const lat = rows.reduce((acc, r) => acc + r.lat, 0) / rows.length;
  const lng = rows.reduce((acc, r) => acc + r.lng, 0) / rows.length;
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
    address: `Central ${city}, India`,
  };
}

export function validateAndNormalizeAllergens(rawAllergens: string[]): string[] {
  const { normalized, unknown } = normalizeAllergenList(rawAllergens);
  if (unknown.length > 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Unknown allergen(s): ${unknown.join(', ')}.`,
      'Use canonical allergens such as dairy, egg, gluten, peanut, shellfish, soy, tree_nut.',
      400,
    );
  }
  return normalized.map((a) => normalizeAllergen(a) ?? a);
}

export async function signupUser(
  db: Db,
  input: { name: string; email: string; password: string },
  now = new Date(),
) {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Unable to create account with these details.',
      'Try logging in or using a different email address.',
      409,
    );
  }

  const passwordHash = await hashPassword(input.password);
  const defaultCity: City = 'Bengaluru';
  const centroid = await getCityCentroid(db, defaultCity);

  const result = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash,
      })
      .returning({ id: users.id, name: users.name, email: users.email, createdAt: users.createdAt });

    if (!user) throw new Error('Failed to insert user');

    await tx.insert(profiles).values({
      userId: user.id,
      diet: 'veg',
      allergens: [],
      budget: 500,
      city: defaultCity,
      address: centroid.address,
      lat: centroid.lat,
      lng: centroid.lng,
    });

    const rawSessionToken = generateOpaqueToken('sess_');
    const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);
    await tx.insert(sessions).values({
      tokenHash: hashToken(rawSessionToken),
      userId: user.id,
      expiresAt,
    });

    return { user, rawSessionToken, expiresAt };
  });

  return result;
}

export async function loginUser(
  db: Db,
  input: { email: string; password: string },
  now = new Date(),
) {
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  const user = rows[0];
  if (!user || !user.passwordHash) {
    throw new AppError(
      'UNAUTHORIZED',
      'Invalid email or password.',
      'Check your email and password and try again.',
      401,
    );
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    throw new AppError(
      'UNAUTHORIZED',
      'Invalid email or password.',
      'Check your email and password and try again.',
      401,
    );
  }

  const rawSessionToken = generateOpaqueToken('sess_');
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);
  await db.insert(sessions).values({
    tokenHash: hashToken(rawSessionToken),
    userId: user.id,
    expiresAt,
  });

  return {
    user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    rawSessionToken,
    expiresAt,
  };
}

export async function logoutSession(db: Db, rawSessionToken: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawSessionToken)));
}

export async function getUserBySessionToken(
  db: Db,
  rawSessionToken: string,
  now = new Date(),
) {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(rawSessionToken)), gt(sessions.expiresAt, now)))
    .limit(1);

  return rows[0] ?? null;
}

export async function getUserByApiToken(db: Db, rawToken: string, now = new Date()) {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      tokenId: apiTokens.id,
    })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(
      and(
        eq(apiTokens.tokenHash, hashToken(rawToken)),
        isNull(apiTokens.revokedAt),
        gt(apiTokens.expiresAt, now),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

export async function getProfile(db: Db, userId: string) {
  const rows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  const profile = rows[0];
  if (!profile) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Complete onboarding first.', 404);
  }
  return profile;
}

export async function updateProfile(
  db: Db,
  userId: string,
  input: {
    diet: Diet;
    allergens: string[];
    budget: number;
    city: City;
    address: string;
    lat: number;
    lng: number;
  },
  options?: { fetchFn?: FetchLike },
) {
  const [prevProfile] = await db
    .select({ city: profiles.city })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  const geo = await verifyAddressInCity(input.address, input.city, {
    fetchFn: options?.fetchFn,
  });

  const normalizedAllergens = validateAndNormalizeAllergens(input.allergens);
  const [updated] = await db
    .update(profiles)
    .set({
      diet: input.diet,
      allergens: normalizedAllergens,
      budget: input.budget,
      city: input.city,
      address: input.address,
      lat: geo.lat ?? input.lat,
      lng: geo.lng ?? input.lng,
    })
    .where(eq(profiles.userId, userId))
    .returning();

  if (!updated) {
    throw new AppError('NOT_FOUND', 'Profile not found.', 'Sign up or log in first.', 404);
  }

  // Clear stale cart if the user switched cities so another city's restaurant never lingers.
  if (prevProfile && prevProfile.city !== input.city) {
    const [userCart] = await db
      .select({ id: carts.id })
      .from(carts)
      .where(eq(carts.userId, userId))
      .limit(1);
    if (userCart) {
      await db.delete(cartItems).where(eq(cartItems.cartId, userCart.id));
      await db
        .update(carts)
        .set({ restaurantId: null, updatedAt: new Date() })
        .where(eq(carts.id, userCart.id));
    }
  }

  return updated;
}

export async function createApiToken(
  db: Db,
  userId: string,
  label: string,
  ttlDays = USER_TOKEN_TTL_DAYS,
  now = new Date(),
) {
  const rawToken = generateOpaqueToken('tw_');
  const expiresAt = new Date(now.getTime() + ttlDays * 86400 * 1000);
  const [row] = await db
    .insert(apiTokens)
    .values({
      userId,
      tokenHash: hashToken(rawToken),
      label,
      expiresAt,
    })
    .returning({
      id: apiTokens.id,
      label: apiTokens.label,
      expiresAt: apiTokens.expiresAt,
    });

  if (!row) throw new Error('Failed to create API token');
  return { ...row, token: rawToken };
}

export async function listApiTokens(db: Db, userId: string) {
  return db
    .select({
      id: apiTokens.id,
      label: apiTokens.label,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
    })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(desc(apiTokens.expiresAt));
}

export async function revokeApiToken(db: Db, userId: string, tokenId: string, now = new Date()) {
  const [updated] = await db
    .update(apiTokens)
    .set({ revokedAt: now })
    .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, userId)))
    .returning({ id: apiTokens.id });

  if (!updated) {
    throw new AppError('NOT_FOUND', 'Token not found.', 'Check the token ID.', 404);
  }
  return updated;
}

export async function createEvalToken(
  db: Db,
  input: { diet: Diet; allergens: string[]; city: City; budget: number },
  now = new Date(),
) {
  const normalizedAllergens = validateAndNormalizeAllergens(input.allergens);
  const centroid = await getCityCentroid(db, input.city);
  const rawToken = generateOpaqueToken('tw_');
  const expiresAt = new Date(now.getTime() + EVAL_TOKEN_TTL_DAYS * 86400 * 1000);

  await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        name: `Eval User (${input.city})`,
      })
      .returning({ id: users.id });

    if (!user) throw new Error('Failed to create eval user');

    await tx.insert(profiles).values({
      userId: user.id,
      diet: input.diet,
      allergens: normalizedAllergens,
      budget: input.budget,
      city: input.city,
      address: centroid.address,
      lat: centroid.lat,
      lng: centroid.lng,
    });

    await tx.insert(apiTokens).values({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      label: 'eval-token',
      expiresAt,
    });
  });

  return { token: rawToken };
}
