import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, getDb, type Db } from '@twiggy/db';
import { createEvalToken, getUserByApiToken } from './auth.js';
import { addToCart } from './cart.js';
import { placeOrder, previewOrder } from './confirm.js';
import { cancelOrder, getOrder } from './orders.js';
import { getWallet, topupWallet } from './wallet.js';

function loadRootEnv() {
  const envPath = path.resolve(__dirname, '../../../.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadRootEnv();

describe('Wallet & Payment core flows', () => {
  let db: Db;

  beforeAll(() => {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) throw new Error('DATABASE_URL is required for wallet tests');
    db = getDb(dbUrl);
  });

  afterAll(async () => {
    await closeDb();
  });

  async function makeEvalUser() {
    const { token } = await createEvalToken(db, {
      diet: 'veg',
      allergens: [],
      city: 'Bengaluru',
      budget: 1000,
    });
    const user = await getUserByApiToken(db, token);
    if (!user) throw new Error('Expected eval user');
    return user.id;
  }

  it('starts at ₹0, tops up, rejects insufficient balance without consuming confirmation, debits atomically, and refunds on cancel', async () => {
    const userId = await makeEvalUser();

    const initial = await getWallet(db, userId);
    expect(initial.balance).toBe(0);
    expect(initial.transactions).toHaveLength(0);

    await addToCart(db, userId, { dish_id: 'D0001', quantity: 1 });
    const preview = await previewOrder(db, userId, {
      ttlSeconds: 300,
      highValueLimit: 2000,
    });

    // Attempt wallet payment with ₹0 balance -> INSUFFICIENT_BALANCE, confirmation must stay unused!
    await expect(
      placeOrder(
        db,
        userId,
        { confirmation_id: preview.confirmation_id, payment_method: 'wallet' },
        { highValueLimit: 2000, simSpeed: 30 },
      ),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });

    // Top up exact total
    const topped = await topupWallet(db, userId, preview.total, 'Test top-up');
    expect(topped.balance).toBe(preview.total);

    // Same confirmation_id must now succeed with wallet!
    const placed = await placeOrder(
      db,
      userId,
      { confirmation_id: preview.confirmation_id, payment_method: 'wallet' },
      { highValueLimit: 2000, simSpeed: 30 },
    );
    expect(placed.payment_method).toBe('wallet');
    expect(placed.payment_status).toBe('PAID');

    const afterDebit = await getWallet(db, userId);
    expect(afterDebit.balance).toBe(0);
    expect(afterDebit.transactions[0]?.type).toBe('DEBIT');

    // Cancel order -> auto-refund to wallet
    const cancelled = await cancelOrder(db, userId, placed.order_id);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.payment_status).toBe('REFUNDED');
    expect(cancelled.refunded_amount).toBe(preview.total);

    const afterRefund = await getWallet(db, userId);
    expect(afterRefund.balance).toBe(preview.total);
    expect(afterRefund.transactions[0]?.type).toBe('REFUND');

    const detail = await getOrder(db, userId, placed.order_id);
    expect(detail.payment_method).toBe('wallet');
    expect(detail.payment_status).toBe('REFUNDED');
  });

  it('supports direct_upi payment without touching wallet balance and refunds to wallet on cancel', async () => {
    const userId = await makeEvalUser();
    await addToCart(db, userId, { dish_id: 'D0001', quantity: 1 });
    const preview = await previewOrder(db, userId, {
      ttlSeconds: 300,
      highValueLimit: 2000,
    });

    const placed = await placeOrder(
      db,
      userId,
      { confirmation_id: preview.confirmation_id, payment_method: 'direct_upi' },
      { highValueLimit: 2000, simSpeed: 30 },
    );
    expect(placed.payment_method).toBe('direct_upi');
    expect(placed.payment_status).toBe('PAID');

    const beforeCancel = await getWallet(db, userId);
    expect(beforeCancel.balance).toBe(0);

    const cancelled = await cancelOrder(db, userId, placed.order_id);
    expect(cancelled.payment_status).toBe('REFUNDED');
    expect(cancelled.refunded_amount).toBe(preview.total);

    const afterCancel = await getWallet(db, userId);
    expect(afterCancel.balance).toBe(preview.total);
  });
});
