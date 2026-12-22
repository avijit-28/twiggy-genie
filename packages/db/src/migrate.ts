import path from 'node:path';
import dotenv from 'dotenv';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { closeDb, getDb } from './client.js';

async function main() {
  dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
  const db = getDb();
  const migrationsFolder = path.resolve(process.cwd(), 'src/migrations');
  await migrate(db, { migrationsFolder });
  console.log('Migrations applied successfully.');
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
