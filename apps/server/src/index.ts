import path from 'node:path';
import dotenv from 'dotenv';
import { closeDb, getDb } from '@twiggy/db';
import { createAppWithSimulator } from './app.js';
import { loadEnv } from './env.js';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const env = loadEnv();
const db = getDb(env.DATABASE_URL);
const { app, simulator } = createAppWithSimulator(db, env);

simulator.start(2000);

const server = app.listen(env.PORT, () => {
  console.log(`Twiggy Genie server listening on ${env.BASE_URL} (port ${env.PORT})`);
});

async function shutdown() {
  simulator.stop();
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
