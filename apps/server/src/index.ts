import path from 'node:path';
import dotenv from 'dotenv';
import { closeDb, getDb } from '@twiggy/db';
import { createApp } from './app.js';
import { loadEnv } from './env.js';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const env = loadEnv();
const db = getDb(env.DATABASE_URL);
const app = createApp(db, env);

const server = app.listen(env.PORT, () => {
  console.log(`Twiggy Genie server listening on ${env.BASE_URL} (port ${env.PORT})`);
});

async function shutdown() {
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
