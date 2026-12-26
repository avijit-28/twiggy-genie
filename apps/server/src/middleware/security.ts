import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '@twiggy/shared';
import type { AppEnv } from '../env.js';

export function securityHeaders(env?: AppEnv) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (env?.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(self)');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    res.setHeader('X-Powered-By', 'Twiggy-Genie');
    next();
  };
}

export function isAllowedOrigin(req: Request, allowed: Set<string>): boolean {
  const origin = req.header('origin');
  if (!origin) return true;
  if (allowed.has(origin)) return true;

  try {
    const originHost = new URL(origin).host;
    const reqHost = req.header('x-forwarded-host')?.split(',')[0]?.trim() || req.header('host');
    if (originHost && reqHost && originHost === reqHost) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function originGuard(env: AppEnv) {
  const allowed = new Set(
    env.ALLOWED_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  return (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    // Requests authenticated by Bearer token (e.g. /mcp or API clients) don't rely on cookies.
    const authHeader = req.header('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      next();
      return;
    }

    if (!isAllowedOrigin(req, allowed)) {
      res.status(403).json({
        code: 'UNAUTHORIZED',
        message: 'Cross-origin request denied.',
        hint: 'Send requests from an allowed origin.',
      });
      return;
    }
    next();
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.httpStatus).json(err.toJSON());
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '),
      hint: 'Check request fields and types.',
    });
    return;
  }

  const cause = err instanceof Error && 'cause' in err ? (err as { cause?: unknown }).cause : undefined;
  const causeMsg = cause instanceof Error ? `${cause.name}: ${cause.message}` : cause ? String(cause) : '';
  console.error('Unhandled error:', err instanceof Error ? err.message : 'Unknown error', causeMsg);
  res.status(500).json({
    code: 'VALIDATION_ERROR',
    message: 'An unexpected server error occurred.',
    hint: 'Please try again in a moment.',
  });
}
