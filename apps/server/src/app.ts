import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import type { Db } from '@twiggy/db';
import type { AppEnv } from './env.js';
import { errorHandler, originGuard, securityHeaders } from './middleware/security.js';
import { createRestRouter } from './rest/routes.js';

export function createApp(db: Db, env: AppEnv): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use(originGuard(env));

  app.use(createRestRouter(db, env));

  app.use(errorHandler);
  return app;
}
