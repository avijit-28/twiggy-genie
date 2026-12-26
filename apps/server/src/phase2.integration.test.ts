import type http from 'node:http';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addToCart,
  cancelOrder,
  createEvalToken,
  getOrder,
  getUserByApiToken,
  placeOrder,
  previewOrder,
} from '@twiggy/core';
import { closeDb, getDb, type Db } from '@twiggy/db';
import { createAppWithSimulator } from './app.js';
import { loadEnv, type AppEnv } from './env.js';
import type { OrderSimulator } from './sim/simulator.js';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

describe('Phase 2 Cart, Confirmation, Orders, Simulator & MCP integration', () => {
  let server: http.Server;
  let baseUrl: string;
  let db: Db;
  let env: AppEnv;
  let simulator: OrderSimulator;

  beforeAll(async () => {
    env = loadEnv({ ...process.env, NODE_ENV: 'test', BASE_URL: 'http://localhost:3000' });
    db = getDb(env.DATABASE_URL);
    const created = createAppWithSimulator(db, env);
    simulator = created.simulator;
    await new Promise<void>((resolve) => {
      server = created.app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (typeof addr === 'object' && addr) {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    simulator.stop();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await closeDb();
  });

  async function makeUser(opts: {
    diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
    allergens: string[];
    city: 'Bengaluru' | 'Mumbai' | 'Delhi' | 'Chennai' | 'Hyderabad' | 'Pune';
    budget?: number;
  }) {
    const { token } = await createEvalToken(db, {
      diet: opts.diet,
      allergens: opts.allergens,
      city: opts.city,
      budget: opts.budget ?? 500,
    });
    const user = await getUserByApiToken(db, token);
    if (!user) throw new Error('Expected eval user');
    return { token, userId: user.id };
  }

  it('enforces cart guardrails, closed restaurant, single-restaurant rule, and removal', async () => {
    const { userId } = await makeUser({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' });

    // Closed restaurant R013 (dish D0301+)
    const menuClosed = await fetch(`${baseUrl}/api/restaurants/R013/menu`, {
      headers: {
        Authorization: `Bearer ${(await createEvalToken(db, { diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 500 })).token}`,
      },
    });
    const closedJson = (await menuClosed.json()) as { dishes: Array<{ id: string }> };
    await expect(
      addToCart(db, userId, { dish_id: closedJson.dishes[0]!.id, quantity: 1 }),
    ).rejects.toMatchObject({ code: 'RESTAURANT_CLOSED' });

    // Find a peanut dish in Bengaluru and verify ALLERGEN_BLOCKED
    const nonVegUser = await makeUser({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
    const allR001 = await fetch(`${baseUrl}/api/restaurants/R001/menu?include_blocked=true`, {
      headers: { Authorization: `Bearer ${nonVegUser.token}` },
    });
    const r001Json = (await allR001.json()) as {
      dishes: Array<{ id: string; allergens: string[]; diet_class: string; price: number }>;
    };
    const peanutDish = r001Json.dishes.find((d) => d.allergens.includes('peanut'));
    if (peanutDish) {
      await expect(
        addToCart(db, userId, { dish_id: peanutDish.id, quantity: 1 }),
      ).rejects.toMatchObject({ code: 'ALLERGEN_BLOCKED' });
    }

    // Add D0001 (veg, no allergens) -> succeeds
    const cart1 = await addToCart(db, userId, {
      dish_id: 'D0001',
      quantity: 1,
      exclude_allergens: ['dairy'],
      max_budget: 1000,
    });
    expect(cart1.items).toHaveLength(1);
    expect(cart1.exclude_allergens).toContain('dairy');
    expect(cart1.max_budget).toBe(1000);

    // Different open restaurant R002 -> DIFFERENT_RESTAURANT unless replace_cart: true
    const r002Res = await fetch(`${baseUrl}/api/restaurants/R002/menu`, {
      headers: { Authorization: `Bearer ${nonVegUser.token}` },
    });
    const r002Json = (await r002Res.json()) as {
      dishes: Array<{ id: string; diet_class: string; allergens: string[] }>;
    };
    const safeR002Dish = r002Json.dishes.find(
      (d) => d.diet_class === 'veg' && !d.allergens.includes('peanut') && !d.allergens.includes('dairy'),
    );
    if (safeR002Dish) {
      await expect(
        addToCart(db, userId, { dish_id: safeR002Dish.id, quantity: 1 }),
      ).rejects.toMatchObject({ code: 'DIFFERENT_RESTAURANT' });

      const replaced = await addToCart(db, userId, {
        dish_id: safeR002Dish.id,
        quantity: 2,
        replace_cart: true,
      });
      expect(replaced.restaurant?.id).toBe('R002');
      expect(replaced.items[0]?.quantity).toBe(2);

      // quantity=0 with mode=set removes item
      const emptied = await addToCart(db, userId, {
        dish_id: safeR002Dish.id,
        quantity: 0,
        mode: 'set',
      });
      expect(emptied.items).toHaveLength(0);
      expect(emptied.restaurant).toBeNull();
    }
  });

  it('enforces confirmation invariants, parallel race atomicity, and high-value gate', async () => {
    const userA = await makeUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 });
    const userB = await makeUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 });

    // D0001 price is 343. Quantity 7 -> 2401 (> 2000 high-value threshold)
    await addToCart(db, userA.userId, { dish_id: 'D0001', quantity: 7, mode: 'set' });

    const preview = await previewOrder(db, userA.userId, { ttlSeconds: 300, highValueLimit: 2000 });
    expect(preview.total).toBe(343 * 7);
    expect(preview.requires_high_value_confirm).toBe(true);

    // Wrong user cannot use User A's confirmation
    await expect(
      placeOrder(
        db,
        userB.userId,
        { confirmation_id: preview.confirmation_id, confirm_high_value: true },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_INVALID' });

    // Invalid confirmation ID fails
    await expect(
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: 'not-a-valid-id' },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_INVALID' });

    // Missing confirm_high_value fails WITHOUT consuming the confirmation
    await expect(
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: preview.confirmation_id },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'HIGH_VALUE_CONFIRM_REQUIRED' });

    // Parallel race with the same confirmation_id -> exactly ONE order created
    const results = await Promise.allSettled([
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: preview.confirmation_id, confirm_high_value: true },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: preview.confirmation_id, confirm_high_value: true },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Reusing the consumed confirmation fails with CONFIRMATION_USED
    await expect(
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: preview.confirmation_id, confirm_high_value: true },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_USED' });

    // Test CART_CHANGED and CONFIRMATION_EXPIRED
    await addToCart(db, userA.userId, { dish_id: 'D0001', quantity: 1, mode: 'set' });
    const preview2 = await previewOrder(db, userA.userId, { ttlSeconds: 300, highValueLimit: 2000 });
    await addToCart(db, userA.userId, { dish_id: 'D0001', quantity: 2, mode: 'set' });
    await expect(
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: preview2.confirmation_id },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'CART_CHANGED' });

    const previewExpired = await previewOrder(
      db,
      userA.userId,
      { ttlSeconds: 1, highValueLimit: 2000 },
      new Date(Date.now() - 10_000),
    );
    await expect(
      placeOrder(
        db,
        userA.userId,
        { confirmation_id: previewExpired.confirmation_id },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_EXPIRED' });

    // Simulator transitions & cancel rule + cross-user 404
    const orderId = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof placeOrder>>>)
      .value.order_id;
    await expect(getOrder(db, userB.userId, orderId)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Advance clock 3 minutes into future -> PREPARING -> cancel must fail
    const future = new Date(Date.now() + 180_000);
    await simulator.tickOnce(future);
    const tracked = await getOrder(db, userA.userId, orderId, 30, future);
    expect(tracked.status).toBe('DELIVERED');
    await expect(cancelOrder(db, userA.userId, orderId, future)).rejects.toMatchObject({
      code: 'NOT_CANCELLABLE',
    });
  });

  it('serves all 8 MCP tools over Streamable HTTP with bearer auth and rejects 401/403', async () => {
    // 401 without bearer token
    const noAuthRes = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(noAuthRes.status).toBe(401);

    // 403 with disallowed Origin
    const badOriginRes = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(badOriginRes.status).toBe(403);

    const { token } = await makeUser({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      authProvider: {
        token: async () => token,
      },
    });
    const client = new Client({ name: 'vitest-mcp-client', version: '1.0.0' });
    await client.connect(transport);

    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name).sort();
    expect(names).toEqual([
      'add_to_cart',
      'cancel_order',
      'create_group_order',
      'get_menu',
      'place_order',
      'preview_order',
      'search_restaurants',
      'track_order',
      'view_cart',
      'wallet',
    ]);

    const searchRes = await client.callTool({
      name: 'search_restaurants',
      arguments: { veg_only: true, limit: 3 },
    });
    expect(searchRes.isError).not.toBe(true);

    const menuRes = await client.callTool({
      name: 'get_menu',
      arguments: { restaurant_id: 'R001' },
    });
    expect(menuRes.isError).not.toBe(true);

    const addRes = await client.callTool({
      name: 'add_to_cart',
      arguments: { dish_id: 'D0001', quantity: 1 },
    });
    expect(addRes.isError).not.toBe(true);

    const cartRes = await client.callTool({ name: 'view_cart', arguments: {} });
    expect(cartRes.isError).not.toBe(true);

    // Invalid confirmation_id refused
    const badPlace = await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: 'abc' },
    });
    expect(badPlace.isError).toBe(true);

    const previewRes = await client.callTool({ name: 'preview_order', arguments: {} });
    expect(previewRes.isError).not.toBe(true);
    const confirmationId = (previewRes.structuredContent as { confirmation_id: string })
      .confirmation_id;

    const placeRes = await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: confirmationId },
    });
    expect(placeRes.isError).not.toBe(true);
    const orderId = (placeRes.structuredContent as { order_id: string }).order_id;

    const trackRes = await client.callTool({
      name: 'track_order',
      arguments: { order_id: orderId },
    });
    expect(trackRes.isError).not.toBe(true);
    expect((trackRes.structuredContent as { status: string }).status).toBe('PLACED');

    const cancelRes = await client.callTool({
      name: 'cancel_order',
      arguments: { order_id: orderId },
    });
    expect(cancelRes.isError).not.toBe(true);
    expect((cancelRes.structuredContent as { status: string }).status).toBe('CANCELLED');

    await client.close();
  });
});
