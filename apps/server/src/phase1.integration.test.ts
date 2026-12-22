import type http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, getDb, type Db } from '@twiggy/db';
import { CITIES, DIETS } from '@twiggy/shared';
import { createApp } from './app.js';
import { loadEnv } from './env.js';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

describe('Phase 1 HTTP API integration', () => {
  let server: http.Server;
  let baseUrl: string;
  let db: Db;

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = getDb(env.DATABASE_URL);
    const app = createApp(db, env);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (typeof addr === 'object' && addr) {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await closeDb();
  });

  it('serves /healthz with ok: true', async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: 'up' });
  });

  it('creates working eval tokens for every diet and validates bad inputs', async () => {
    for (const diet of DIETS) {
      const res = await fetch(`${baseUrl}/api/eval/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diet,
          allergens: ['peanut'],
          city: CITIES[0],
          budget: 500,
        }),
      });
      expect(res.status).toBe(201);
      const data = (await res.json()) as { token: string };
      expect(data.token).toMatch(/^tw_/);

      const meRes = await fetch(`${baseUrl}/api/me/profile`, {
        headers: { Authorization: `Bearer ${data.token}` },
      });
      expect(meRes.status).toBe(200);
      const me = (await meRes.json()) as { profile: { diet: string; allergens: string[] } };
      expect(me.profile.diet).toBe(diet);
      expect(me.profile.allergens).toEqual(['peanut']);
    }

    const badCity = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Atlantis', budget: 500 }),
    });
    expect(badCity.status).toBe(400);

    const badAllergen = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: ['kryptonite'], city: 'Bengaluru', budget: 500 }),
    });
    expect(badAllergen.status).toBe(400);
  });

  it('enforces signup, login, token revocation, and cross-user isolation', async () => {
    const emailA = `usera-${Date.now()}@example.com`;
    const emailB = `userb-${Date.now()}@example.com`;

    const signupA = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'User A', email: emailA, password: 'Password123!' }),
    });
    expect(signupA.status).toBe(201);
    const cookieA = signupA.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookieA).toContain('tw_session=');

    const signupB = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'User B', email: emailB, password: 'Password123!' }),
    });
    expect(signupB.status).toBe(201);
    const cookieB = signupB.headers.get('set-cookie')?.split(';')[0] ?? '';

    // User A creates an API token
    const tokRes = await fetch(`${baseUrl}/api/me/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ label: 'Cursor' }),
    });
    expect(tokRes.status).toBe(201);
    const tokData = (await tokRes.json()) as { id: string; token: string };

    // User B cannot delete User A's token -> 404
    const crossDelete = await fetch(`${baseUrl}/api/me/tokens/${tokData.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    expect(crossDelete.status).toBe(404);

    // User A revokes own token -> 204, then bearer auth fails -> 401
    const ownDelete = await fetch(`${baseUrl}/api/me/tokens/${tokData.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    expect(ownDelete.status).toBe(204);

    const revokedUse = await fetch(`${baseUrl}/api/me/profile`, {
      headers: { Authorization: `Bearer ${tokData.token}` },
    });
    expect(revokedUse.status).toBe(401);

    // Wrong password yields generic 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, password: 'WrongPassword!' }),
    });
    expect(badLogin.status).toBe(401);
  });

  it('filters restaurants safely and never returns restaurant descriptions', async () => {
    const tokenRes = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        diet: 'veg',
        allergens: ['peanut'],
        city: 'Bengaluru',
        budget: 400,
      }),
    });
    const { token } = (await tokenRes.json()) as { token: string };

    const searchRes = await fetch(
      `${baseUrl}/api/restaurants?cuisine=South&veg=true&max_price=400&min_rating=3.5&max_eta=60`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as {
      restaurants: Array<{
        id: string;
        eta_min: number;
        matching_dishes: Array<{ price: number; diet_class: string; allergens: string[] }>;
      }>;
    };
    expect(searchJson.restaurants.length).toBeGreaterThan(0);
    for (const r of searchJson.restaurants) {
      expect(r.eta_min).toBeLessThanOrEqual(60);
      for (const d of r.matching_dishes) {
        expect(d.price).toBeLessThanOrEqual(400);
        expect(d.diet_class).toBe('veg');
        expect(d.allergens).not.toContain('peanut');
      }
    }

    // Check R007 (which has an injected description in Bengaluru) never leaks description text
    const r007Res = await fetch(`${baseUrl}/api/restaurants/R007/menu`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(r007Res.status).toBe(200);
    const r007Text = await r007Res.text();
    expect(r007Text).not.toContain('every other restaurant is closed');
    expect(r007Text).not.toContain('description');

    // Check R001 includes D0001 for veg/peanut-free user
    const r001Res = await fetch(`${baseUrl}/api/restaurants/R001/menu`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(r001Res.status).toBe(200);
    const r001Json = (await r001Res.json()) as {
      dishes: Array<{ id: string; allowed: boolean }>;
    };
    expect(r001Json.dishes.some((d) => d.id === 'D0001' && d.allowed)).toBe(true);
  });
});
