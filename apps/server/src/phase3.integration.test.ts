import type http from 'node:http';
import path from 'node:path';
import { MockLanguageModelV3 } from 'ai/test';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addToCart, createEvalToken, getUserByApiToken, listOrders } from '@twiggy/core';
import { closeDb, getDb, type Db } from '@twiggy/db';
import { runGenieTurn, type GenieSseEvent } from './agent/genie.js';
import { createAppWithSimulator } from './app.js';
import { loadEnv, type AppEnv } from './env.js';
import type { OrderSimulator } from './sim/simulator.js';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

describe('Phase 3 Genie consent gate & MCP agent loop', () => {
  let server: http.Server;
  let baseUrl: string;
  let db: Db;
  let env: AppEnv;
  let simulator: OrderSimulator | undefined;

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
    simulator?.stop();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await closeDb();
  });

  it('blocks preview + place in the same turn and allows placing after explicit yes in a later turn', async () => {
    const { token } = await createEvalToken(db, {
      diet: 'veg',
      allergens: [],
      city: 'Bengaluru',
      budget: 1000,
    });
    const user = await getUserByApiToken(db, token);
    if (!user) throw new Error('Expected eval user');

    await addToCart(db, user.id, { dish_id: 'D0001', quantity: 1, mode: 'set' });

    // Fake model that tries to preview_order AND place_order in the same turn!
    let step = 0;
    const fakeSameTurnModel = new MockLanguageModelV3({
      doStream: async () => {
        step += 1;
        if (step === 1) {
          return {
            stream: new ReadableStream({
              start(c) {
                c.enqueue({
                  type: 'tool-call',
                  toolCallId: 'tc_1',
                  toolName: 'preview_order',
                  input: '{}',
                });
                c.enqueue({
                  type: 'finish',
                  finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
                  usage: {
                    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                    outputTokens: { total: 10, text: 5, reasoning: 5 },
                  },
                });
                c.close();
              },
            }),
          };
        }
        if (step === 2) {
          return {
            stream: new ReadableStream({
              start(c) {
                c.enqueue({
                  type: 'tool-call',
                  toolCallId: 'tc_2',
                  toolName: 'place_order',
                  input: JSON.stringify({ confirmation_id: 'forged-or-early' }),
                });
                c.enqueue({
                  type: 'finish',
                  finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
                  usage: {
                    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                    outputTokens: { total: 10, text: 5, reasoning: 5 },
                  },
                });
                c.close();
              },
            }),
          };
        }
        return {
          stream: new ReadableStream({
            start(c) {
              c.enqueue({ type: 'text-start', id: 't1' });
              c.enqueue({ type: 'text-delta', id: 't1', delta: 'Preview ready. Place it?' });
              c.enqueue({ type: 'text-end', id: 't1' });
              c.enqueue({
                type: 'finish',
                finishReason: { unified: 'stop', raw: 'stop' },
                usage: {
                  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 10, text: 10, reasoning: 0 },
                },
              });
              c.close();
            },
          }),
        };
      },
    });

    const eventsTurn1: GenieSseEvent[] = [];
    const turn1 = await runGenieTurn({
      db,
      env,
      userId: user.id,
      bearerToken: token,
      mcpUrl: `${baseUrl}/mcp`,
      message: 'order idli sambar',
      emit: (ev) => eventsTurn1.push(ev),
      modelOverride: fakeSameTurnModel,
    });

    const placeBlocked = eventsTurn1.find(
      (e) => e.event === 'tool_end' && e.data.name === 'place_order',
    );
    expect(placeBlocked).toBeDefined();
    if (placeBlocked?.event === 'tool_end') {
      expect(placeBlocked.data.ok).toBe(false);
    }
    expect(await listOrders(db, user.id, env.SIM_SPEED)).toHaveLength(0);

    // Turn 2: "yes, but make it two" -> still blocked!
    const fakePlaceModel = () => {
      let s = 0;
      return new MockLanguageModelV3({
        doStream: async () => {
          s += 1;
          if (s === 1) {
            return {
              stream: new ReadableStream({
                start(c) {
                  c.enqueue({
                    type: 'tool-call',
                    toolCallId: 'tc_p',
                    toolName: 'place_order',
                    input: JSON.stringify({ confirmation_id: 'wrong-id-model-guessed' }),
                  });
                  c.enqueue({
                    type: 'finish',
                    finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
                    usage: {
                      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                      outputTokens: { total: 10, text: 5, reasoning: 5 },
                    },
                  });
                  c.close();
                },
              }),
            };
          }
          return {
            stream: new ReadableStream({
              start(c) {
                c.enqueue({ type: 'text-start', id: 't2' });
                c.enqueue({ type: 'text-delta', id: 't2', delta: 'Done.' });
                c.enqueue({ type: 'text-end', id: 't2' });
                c.enqueue({
                  type: 'finish',
                  finishReason: { unified: 'stop', raw: 'stop' },
                  usage: {
                    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                    outputTokens: { total: 10, text: 5, reasoning: 0 },
                  },
                });
                c.close();
              },
            }),
          };
        },
      });
    };

    const eventsTurn2: GenieSseEvent[] = [];
    await runGenieTurn({
      db,
      env,
      userId: user.id,
      bearerToken: token,
      mcpUrl: `${baseUrl}/mcp`,
      sessionId: turn1.sessionId,
      message: 'yes, but make it two',
      emit: (ev) => eventsTurn2.push(ev),
      modelOverride: fakePlaceModel(),
    });
    expect(await listOrders(db, user.id, env.SIM_SPEED)).toHaveLength(0);

    // Turn 3: "haan kar do" -> consent gate passes, overwrites confirmation_id, places 1 order!
    const eventsTurn3: GenieSseEvent[] = [];
    await runGenieTurn({
      db,
      env,
      userId: user.id,
      bearerToken: token,
      mcpUrl: `${baseUrl}/mcp`,
      sessionId: turn1.sessionId,
      message: 'haan kar do',
      emit: (ev) => eventsTurn3.push(ev),
      modelOverride: fakePlaceModel(),
    });

    const placedEvent = eventsTurn3.find((e) => e.event === 'order');
    expect(placedEvent).toBeDefined();
    expect(await listOrders(db, user.id, env.SIM_SPEED)).toHaveLength(1);
  });
});
