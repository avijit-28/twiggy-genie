import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import type { Db } from '@twiggy/db';
import type { AppEnv } from './env.js';
import { createMcpHandler } from './mcp/server.js';
import { errorHandler, originGuard, securityHeaders } from './middleware/security.js';
import { createRestRouter } from './rest/routes.js';
import { OrderSimulator } from './sim/simulator.js';

export function createAppWithSimulator(db: Db, env: AppEnv): {
  app: Express;
  simulator: OrderSimulator;
} {
  const app = express();
  const simulator = new OrderSimulator(db, env.SIM_SPEED);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use(originGuard(env));

  app.all('/mcp', createMcpHandler(db, env, simulator));
  app.use(createRestRouter(db, env, simulator));

  app.use(errorHandler);
  return { app, simulator };
}

export function createApp(db: Db, env: AppEnv): Express {
  return createAppWithSimulator(db, env).app;
}
