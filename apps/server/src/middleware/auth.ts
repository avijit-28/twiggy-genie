import type { NextFunction, Request, Response } from 'express';
import { getUserByApiToken, getUserBySessionToken } from '@twiggy/core';
import type { Db } from '@twiggy/db';
import { AppError } from '@twiggy/shared';

export const SESSION_COOKIE_NAME = 'tw_session';

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(/\s+/, 2);
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export function requireAuth(db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const bearer = extractBearerToken(req);
      if (bearer) {
        const tokenUser = await getUserByApiToken(db, bearer);
        if (!tokenUser) {
          throw new AppError(
            'UNAUTHORIZED',
            'Invalid, expired, or revoked bearer token.',
            'Generate a fresh token via /api/eval/token or /connect.',
            401,
          );
        }
        req.authUser = {
          id: tokenUser.id,
          name: tokenUser.name,
          email: tokenUser.email,
        };
        next();
        return;
      }

      const sessionCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      if (sessionCookie) {
        const sessionUser = await getUserBySessionToken(db, sessionCookie);
        if (sessionUser) {
          req.authUser = sessionUser;
          next();
          return;
        }
      }

      throw new AppError(
        'UNAUTHORIZED',
        'Authentication required.',
        'Sign in or provide an Authorization: Bearer token.',
        401,
      );
    } catch (err) {
      next(err);
    }
  };
}

export function optionalAuth(db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const bearer = extractBearerToken(req);
      if (bearer) {
        const tokenUser = await getUserByApiToken(db, bearer);
        if (tokenUser) {
          req.authUser = {
            id: tokenUser.id,
            name: tokenUser.name,
            email: tokenUser.email,
          };
          next();
          return;
        }
      }

      const sessionCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      if (sessionCookie) {
        const sessionUser = await getUserBySessionToken(db, sessionCookie);
        if (sessionUser) {
          req.authUser = sessionUser;
        }
      }
      next();
    } catch {
      next();
    }
  };
}
