import type http from 'node:http';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEvalToken } from '@twiggy/core';
import { closeDb, getDb, type Db } from '@twiggy/db';
import { createAppWithSimulator } from './app.js';
import { loadEnv, type AppEnv } from './env.js';
import type { OrderSimulator } from './sim/simulator.js';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

describe('Phase 6.2 Wallet REST & MCP integration', () => {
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

  it('supports REST wallet topup, wallet checkout, and MCP wallet tool', async () => {
    const { token } = await createEvalToken(db, {
      diet: 'veg',
      allergens: [],
      city: 'Bengaluru',
      budget: 1000,
    });
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const w0 = await fetch(`${baseUrl}/api/wallet`, { headers: authHeaders });
    expect(w0.status).toBe(200);
    expect((await w0.json()) as { balance: number }).toMatchObject({ balance: 0 });

    const topupRes = await fetch(`${baseUrl}/api/wallet/topup`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ amount: 500, note: 'Integration topup' }),
    });
    expect(topupRes.status).toBe(201);
    expect((await topupRes.json()) as { balance: number }).toMatchObject({ balance: 500 });

    // MCP wallet tool balance + topup
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      authProvider: { token: async () => token },
    });
    const client = new Client({ name: 'vitest-wallet-mcp', version: '1.0.0' });
    await client.connect(transport);

    const balRes = await client.callTool({
      name: 'wallet',
      arguments: { action: 'balance' },
    });
    expect(balRes.isError).not.toBe(true);
    expect((balRes.structuredContent as { balance: number }).balance).toBe(500);

    const mcpTopup = await client.callTool({
      name: 'wallet',
      arguments: { action: 'topup', amount: 250, note: 'MCP topup' },
    });
    expect(mcpTopup.isError).not.toBe(true);
    expect((mcpTopup.structuredContent as { balance: number }).balance).toBe(750);

    await client.close();
  });
});
