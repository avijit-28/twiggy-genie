import { and, gt, lt, sql } from 'drizzle-orm';
import type { Db } from '@twiggy/db';
import { rateEvents } from '@twiggy/db';
import { AppError } from '@twiggy/shared';

export async function checkRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowSeconds: number,
  now = new Date(),
): Promise<void> {
  const windowStart = new Date(now.getTime() - windowSeconds * 1000);

  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(rateEvents)
    .where(and(sql`${rateEvents.key} = ${key}`, gt(rateEvents.at, windowStart)));

  const currentCount = countRows[0]?.count ?? 0;
  if (currentCount >= limit) {
    throw new AppError(
      'RATE_LIMITED',
      'Too many requests. Please slow down and try again shortly.',
      `Wait up to ${windowSeconds} seconds before retrying.`,
      429,
    );
  }

  await db.insert(rateEvents).values({ key, at: now });

  // Best-effort cleanup of stale entries older than 1 hour
  if (Math.random() < 0.05) {
    const pruneBefore = new Date(now.getTime() - 3600 * 1000);
    await db.delete(rateEvents).where(lt(rateEvents.at, pruneBefore));
  }
}
