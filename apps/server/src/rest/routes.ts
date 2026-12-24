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
  listApiTokens,
  listOrders,
  listUserChatSessions,
  loginUser,
  logoutSession,
  placeOrder,
  previewOrder,
  revokeApiToken,
  searchRestaurants,
  signupUser,
  updateProfile,
  viewCart,
} from '@twiggy/core';
import { pingDb, type Db } from '@twiggy/db';
import {
  AddToCartSchema,
  ChatRequestSchema,
  CreateTokenSchema,
  EvalTokenSchema,
  GroupCartItemSchema,
  LoginSchema,
  PlaceOrderSchema,
  ProfileUpdateSchema,
  SearchRestaurantsSchema,
  SignupSchema,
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

  router.get('/api/restaurants', auth, async (req, res, next) => {
    try {
      const rawQuery = req.query;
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

  return router;
}
