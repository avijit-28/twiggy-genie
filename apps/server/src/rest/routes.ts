import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  addGroupCartItem,
  addToCart,
  cancelOrder,
  checkRateLimit,
  checkoutGroupCartToHostCart,
  createApiToken,
  createEvalToken,
  createGroupCart,
  getChatSessionMessages,
  getGroupCartByCode,
  getMenu,
  getOrder,
  getProfile,
  getUsualOrders,
  getWallet,
  listApiTokens,
  listOrders,
  listUserChatSessions,
  loginUser,
  logoutSession,
  placeOrder,
  previewOrder,
  reverseGeocodeLocation,
  revokeApiToken,
  searchRestaurants,
  signupUser,
  topupWallet,
  updateProfile,
  viewCart,
} from '@twiggy/core';
import { pingDb, type Db } from '@twiggy/db';
import {
  AddToCartSchema,
  AppError,
  ChatRequestSchema,
  CreateTokenSchema,
  EvalTokenSchema,
  GroupCartItemSchema,
  LoginSchema,
  PlaceOrderSchema,
  ProfileUpdateSchema,
  ReverseGeocodeSchema,
  SearchRestaurantsSchema,
  SignupSchema,
  WalletTopupSchema,
} from '@twiggy/shared';
import type { AppEnv } from '../env.js';
import { extractBearerToken, optionalAuth, requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import type { OrderSimulator } from '../sim/simulator.js';
import { runGenieTurn } from '../agent/genie.js';

function getClientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || 'unknown';
}

function cookieOptions(env: AppEnv, expires: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires,
  };
}

export function createRestRouter(db: Db, env: AppEnv, simulator: OrderSimulator): Router {
  const router = Router();
  const auth = requireAuth(db);

  router.get('/healthz', async (_req, res) => {
    try {
      await pingDb(db);
      res.json({ ok: true, db: 'up' });
    } catch {
      res.status(503).json({ ok: false, db: 'down' });
    }
  });

  router.post('/api/auth/signup', async (req, res, next) => {
    try {
      await checkRateLimit(db, `auth:${getClientIp(req)}`, 10, 60);
      const input = SignupSchema.parse(req.body);
      const { user, rawSessionToken, expiresAt } = await signupUser(db, input);
      res.cookie(SESSION_COOKIE_NAME, rawSessionToken, cookieOptions(env, expiresAt));
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/auth/login', async (req, res, next) => {
    try {
      await checkRateLimit(db, `auth:${getClientIp(req)}`, 10, 60);
      const input = LoginSchema.parse(req.body);
      const { user, rawSessionToken, expiresAt } = await loginUser(db, input);
      res.cookie(SESSION_COOKIE_NAME, rawSessionToken, cookieOptions(env, expiresAt));
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/auth/logout', async (req, res, next) => {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      if (token) {
        await logoutSession(db, token);
      }
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/eval/token', async (req, res, next) => {
    try {
      await checkRateLimit(db, `eval:${getClientIp(req)}`, 60, 60);
      const input = EvalTokenSchema.parse(req.body);
      const result = await createEvalToken(db, input);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/me/profile', auth, async (req, res, next) => {
    try {
      const profile = await getProfile(db, req.authUser!.id);
      res.json({ user: req.authUser, profile });
    } catch (err) {
      next(err);
    }
  });

  router.put('/api/me/profile', auth, async (req, res, next) => {
    try {
      const input = ProfileUpdateSchema.parse(req.body);
      const profile = await updateProfile(db, req.authUser!.id, input);
      res.json({ profile });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/location/reverse', auth, async (req, res, next) => {
    try {
      await checkRateLimit(db, `geo:${req.authUser!.id}`, 20, 60);
      const { lat, lng } = ReverseGeocodeSchema.parse(req.body);
      const result = await reverseGeocodeLocation(lat, lng);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/location/route', auth, async (req, res, next) => {
    try {
      const QuerySchema = z.object({
        fromLat: z.coerce.number().finite().min(-90).max(90),
        fromLng: z.coerce.number().finite().min(-180).max(180),
        toLat: z.coerce.number().finite().min(-90).max(90),
        toLng: z.coerce.number().finite().min(-180).max(180),
      });
      const { fromLat, fromLng, toLat, toLng } = QuerySchema.parse(req.query);

      try {
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
        const resp = await fetch(osrmUrl, {
          headers: { 'User-Agent': 'TwiggyGenie/1.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            code?: string;
            routes?: Array<{
              distance?: number;
              duration?: number;
              geometry?: { coordinates?: Array<[number, number]> };
            }>;
          };
          const best = data.routes?.[0];
          const coords = best?.geometry?.coordinates;
          if (coords && coords.length >= 2) {
            res.json({
              points: coords.map(([lng, lat]) => ({ lat, lng })),
              distance_km:
                typeof best.distance === 'number'
                  ? Number((best.distance / 1000).toFixed(2))
                  : null,
              duration_min:
                typeof best.duration === 'number'
                  ? Math.max(1, Math.round(best.duration / 60))
                  : null,
              source: 'osrm',
            });
            return;
          }
        }
      } catch {
        // Fall through to direct fallback
      }

      res.json({
        points: [
          { lat: fromLat, lng: fromLng },
          { lat: toLat, lng: toLng },
        ],
        distance_km: null,
        duration_min: null,
        source: 'fallback',
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/me/tokens', auth, async (req, res, next) => {
    try {
      const tokens = await listApiTokens(db, req.authUser!.id);
      res.json({ tokens });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/me/tokens', auth, async (req, res, next) => {
    try {
      const input = CreateTokenSchema.parse(req.body ?? {});
      const token = await createApiToken(db, req.authUser!.id, input.label);
      res.status(201).json(token);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/api/me/tokens/:id', auth, async (req, res, next) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      await revokeApiToken(db, req.authUser!.id, id);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/wallet', auth, async (req, res, next) => {
    try {
      const limit =
        typeof req.query.limit === 'string' && !Number.isNaN(Number(req.query.limit))
          ? Number(req.query.limit)
          : 20;
      const wallet = await getWallet(db, req.authUser!.id, limit);
      res.json(wallet);
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/wallet/topup', auth, async (req, res, next) => {
    try {
      const input = WalletTopupSchema.parse(req.body);
      const result = await topupWallet(db, req.authUser!.id, input.amount, input.note);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/restaurants', auth, async (req, res, next) => {
    try {
      const rawQuery = req.query;
      const excludeAllergens =
        typeof rawQuery.exclude_allergens === 'string' && rawQuery.exclude_allergens.trim()
          ? rawQuery.exclude_allergens
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;
      const filters = SearchRestaurantsSchema.parse({
        query: typeof rawQuery.q === 'string' ? rawQuery.q : undefined,
        cuisine: typeof rawQuery.cuisine === 'string' ? rawQuery.cuisine : undefined,
        veg_only: rawQuery.veg === 'true' ? true : undefined,
        max_price:
          typeof rawQuery.max_price === 'string' ? Number(rawQuery.max_price) : undefined,
        min_rating:
          typeof rawQuery.min_rating === 'string' ? Number(rawQuery.min_rating) : undefined,
        max_eta_min:
          typeof rawQuery.max_eta === 'string' ? Number(rawQuery.max_eta) : undefined,
        spice_min:
          typeof rawQuery.spice_min === 'string' ? Number(rawQuery.spice_min) : undefined,
        spice_max:
          typeof rawQuery.spice_max === 'string' ? Number(rawQuery.spice_max) : undefined,
        exclude_allergens: excludeAllergens,
        open_now: rawQuery.open_now === 'true' ? true : undefined,
        limit: typeof rawQuery.limit === 'string' ? Number(rawQuery.limit) : undefined,
      });
      const result = await searchRestaurants(db, req.authUser!.id, filters);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/restaurants/:id/menu', auth, async (req, res, next) => {
    try {
      const restaurantId = z.string().trim().min(1).max(32).parse(req.params.id);
      const includeBlocked = req.query.include_blocked === 'true';
      const menu = await getMenu(db, req.authUser!.id, restaurantId, includeBlocked);
      res.json(menu);
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/cart', auth, async (req, res, next) => {
    try {
      const cart = await viewCart(db, req.authUser!.id);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/cart/items', auth, async (req, res, next) => {
    try {
      const input = AddToCartSchema.parse(req.body);
      const cart = await addToCart(db, req.authUser!.id, input);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/orders/preview', auth, async (req, res, next) => {
    try {
      const confirmation = await previewOrder(db, req.authUser!.id, {
        ttlSeconds: env.CONFIRMATION_TTL_SECONDS,
        highValueLimit: env.HIGH_VALUE_LIMIT,
      });
      res.json({ confirmation });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/orders', auth, async (req, res, next) => {
    try {
      const input = PlaceOrderSchema.parse(req.body);
      const order = await placeOrder(db, req.authUser!.id, input, {
        highValueLimit: env.HIGH_VALUE_LIMIT,
        simSpeed: env.SIM_SPEED,
      });
      res.status(201).json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/orders', auth, async (req, res, next) => {
    try {
      const result = await listOrders(db, req.authUser!.id, env.SIM_SPEED);
      res.json({ orders: result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/orders/:id', auth, async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      const order = await getOrder(db, req.authUser!.id, orderId, env.SIM_SPEED);
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/orders/:id/cancel', auth, async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      const result = await cancelOrder(db, req.authUser!.id, orderId);
      simulator.emitStatus({
        orderId: result.order_id,
        userId: req.authUser!.id,
        status: 'CANCELLED',
        at: result.cancelled_at,
      });
      res.json({ order: result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/orders/:id/events', auth, async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      const order = await getOrder(db, req.authUser!.id, orderId, env.SIM_SPEED);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const send = (status: string, at: string) => {
        res.write(`event: status\ndata: ${JSON.stringify({ status, at })}\n\n`);
      };

      send(order.status, new Date().toISOString());

      const unsubscribe = simulator.subscribe(orderId, (event) => {
        send(event.status, event.at);
      });

      const keepalive = setInterval(() => {
        res.write(': keepalive\n\n');
      }, 15000);

      req.on('close', () => {
        clearInterval(keepalive);
        unsubscribe();
        res.end();
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/me/usuals', auth, async (req, res, next) => {
    try {
      const usuals = await getUsualOrders(db, req.authUser!.id, 3);
      res.json({ usuals });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/group-carts', auth, async (req, res, next) => {
    try {
      const group_cart = await createGroupCart(db, req.authUser!.id);
      res.status(201).json({ group_cart });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/group-carts/:code', optionalAuth(db), async (req, res, next) => {
    try {
      const code = z.string().trim().min(4).max(32).parse(req.params.code);
      const group_cart = await getGroupCartByCode(
        db,
        req.authUser?.id ?? null,
        code,
        env.SIM_SPEED,
      );
      res.json({ group_cart });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/group-carts/:code/events', async (req, res, next) => {
    try {
      const code = z.string().trim().min(4).max(32).parse(req.params.code);
      const group_cart = await getGroupCartByCode(db, null, code, env.SIM_SPEED);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const send = (status: string, at: string) => {
        res.write(`event: status\ndata: ${JSON.stringify({ status, at })}\n\n`);
      };

      if (group_cart.order) {
        send(group_cart.order.status, new Date().toISOString());
        const unsubscribe = simulator.subscribe(group_cart.order.order_id, (event) => {
          send(event.status, event.at);
        });
        const keepalive = setInterval(() => {
          res.write(': keepalive\n\n');
        }, 15000);
        req.on('close', () => {
          clearInterval(keepalive);
          unsubscribe();
          res.end();
        });
      } else {
        res.write(': waiting\n\n');
        res.end();
      }
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/group-carts/:code/items', auth, async (req, res, next) => {
    try {
      const code = z.string().trim().min(4).max(32).parse(req.params.code);
      const input = GroupCartItemSchema.parse(req.body);
      const group_cart = await addGroupCartItem(db, req.authUser!.id, code, input);
      res.json({ group_cart });
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/group-carts/:code/checkout', auth, async (req, res, next) => {
    try {
      const code = z.string().trim().min(4).max(32).parse(req.params.code);
      const cart = await checkoutGroupCartToHostCart(db, req.authUser!.id, code);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/chat/sessions', auth, async (req, res, next) => {
    try {
      const sessions = await listUserChatSessions(db, req.authUser!.id);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/api/chat/sessions/:id', auth, async (req, res, next) => {
    try {
      const sessionId = z.string().uuid().parse(req.params.id);
      const result = await getChatSessionMessages(db, req.authUser!.id, sessionId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/api/chat', auth, async (req, res, next) => {
    try {
      await checkRateLimit(db, `chat:${req.authUser!.id}`, 20, 60);
      const input = ChatRequestSchema.parse(req.body);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (event: string, data: unknown) => {
        if (!res.writableEnded) {
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        }
      };

      const bearer = extractBearerToken(req) ?? undefined;
      const localPort = req.socket.localPort ?? env.PORT;
      const host = req.get('host');
      const origin =
        req.header('origin') ?? (host ? `${req.protocol}://${host}` : undefined);

      await runGenieTurn({
        db,
        env,
        userId: req.authUser!.id,
        bearerToken: bearer,
        mcpUrl: `http://127.0.0.1:${localPort}/mcp`,
        origin,
        sessionId: input.session_id,
        message: input.message,
        consentAction: input.consent_action,
        emit: (ev) => writeEvent(ev.event, ev.data),
      });

      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (res.headersSent) {
        const message = err instanceof Error ? err.message : 'Chat stream failed';
        res.write(`event: error\ndata: ${JSON.stringify({ code: 'CHAT_ERROR', message })}\n\n`);
        res.write(`event: done\ndata: {}\n\n`);
        res.end();
        return;
      }
      next(err);
    }
  });

  router.post('/api/chat/tts', auth, async (req, res, next) => {
    try {
      await checkRateLimit(db, `tts:${req.authUser!.id}`, 30, 60);
      const { text } = z
        .object({ text: z.string().trim().min(1).max(1200) })
        .parse(req.body);

      if (!env.GOOGLE_GENERATIVE_AI_API_KEY) {
        throw new AppError(
          'VALIDATION_ERROR',
          'TTS service is not configured',
          'Set GOOGLE_GENERATIVE_AI_API_KEY in .env.',
          503,
        );
      }

      const spokenText = text
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\s*[-*]\s+/gm, '')
        .replace(/₹\s*(\d+)/g, '$1 rupees')
        .replace(/\s+/g, ' ')
        .trim();

      if (!spokenText) {
        throw new AppError(
          'VALIDATION_ERROR',
          'No speakable text provided',
          'Send non-empty text to synthesize.',
          400,
        );
      }

      const ttsRes = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GOOGLE_GENERATIVE_AI_API_KEY,
          },
          body: JSON.stringify({
            model: 'gemini-3.8-flash-tts',
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text: spokenText,
                    annotations: [
                      {
                        type: 'speech_metadata',
                        style: 'warm, natural, friendly conversational',
                      },
                    ],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ voice: 'bn-in-podcaster-1' }],
            },
          }),
          signal: AbortSignal.timeout(20000),
        },
      );

      if (!ttsRes.ok) {
        throw new AppError(
          'VALIDATION_ERROR',
          'TTS synthesis failed',
          `Upstream status ${ttsRes.status}`,
          502,
        );
      }

      const data = (await ttsRes.json()) as {
        outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
        steps?: Array<{ content?: Array<{ type?: string; data?: string; mime_type?: string }> }>;
      };
      const audioPart =
        data.outputs?.find((p) => p.type === 'audio' && p.data) ??
        data.steps?.flatMap((s) => s.content ?? []).find((p) => p.type === 'audio' && p.data);

      if (!audioPart?.data) {
        throw new AppError(
          'VALIDATION_ERROR',
          'TTS returned no audio data',
          'Retry synthesis or use browser fallback.',
          502,
        );
      }

      res.setHeader('Content-Type', audioPart.mime_type || 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(audioPart.data, 'base64'));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
