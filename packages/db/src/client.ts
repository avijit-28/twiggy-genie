import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

let clientInstance: postgres.Sql | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  if (!clientInstance || !dbInstance) {
    clientInstance = postgres(databaseUrl, {
      max: 10,
      idle_timeout: 20,
      max_lifetime: 300,
      connect_timeout: 15,
      prepare: false,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1') ? false : 'require',
    });
    dbInstance = drizzle(clientInstance, { schema });
  }
  return dbInstance;
}

export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`SELECT 1`);
}

export async function closeDb() {
  if (clientInstance) {
    await clientInstance.end({ timeout: 5 });
    clientInstance = null;
    dbInstance = null;
  }
}

export type Db = ReturnType<typeof getDb>;
