import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  checkRateLimit,
  createApiToken,
  createEvalToken,
  getMenu,
  getProfile,
  listApiTokens,
  loginUser,
  logoutSession,
  revokeApiToken,
  searchRestaurants,
  signupUser,
  updateProfile,
} from '@twiggy/core';
import { pingDb, type Db } from '@twiggy/db';
import {
  CreateTokenSchema,
  EvalTokenSchema,
  LoginSchema,
  ProfileUpdateSchema,
  SearchRestaurantsSchema,
  SignupSchema,
} from '@twiggy/shared';
import type { AppEnv } from '../env.js';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';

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

export function createRestRouter(db: Db, env: AppEnv): Router {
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

  return router;
}
