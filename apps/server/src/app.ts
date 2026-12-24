import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import type { Db } from '@twiggy/db';
import type { AppEnv } from './env.js';
import { createMcpHandler } from './mcp/server.js';
import { errorHandler, originGuard, securityHeaders } from './middleware/security.js';
import { createRestRouter } from './rest/routes.js';
import { OrderSimulator } from './sim/simulator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

export function createAppWithSimulator(db: Db, env: AppEnv): {
  app: Express;
  simulator: OrderSimulator;
} {
  const app = express();
  const simulator = new OrderSimulator(db, env.SIM_SPEED);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders(env));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use(originGuard(env));

  app.all('/mcp', createMcpHandler(db, env, simulator));
  app.use(createRestRouter(db, env, simulator));

  if (fs.existsSync(path.join(WEB_DIST_DIR, 'index.html'))) {
    app.use(express.static(WEB_DIST_DIR));
    app.get(/^\/(?!api\/|mcp$|healthz$).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
    });
  }

  app.use(errorHandler);
  return { app, simulator };
}

export function createApp(db: Db, env: AppEnv): Express {
  return createAppWithSimulator(db, env).app;
}
