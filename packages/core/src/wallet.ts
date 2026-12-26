import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { wallets, walletTransactions, type Db } from '@twiggy/db';
import { AppError } from '@twiggy/shared';

export type WalletTx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type WalletTransactionType = 'CREDIT' | 'DEBIT' | 'REFUND';

export interface WalletTransactionView {
  id: string;
  type: WalletTransactionType;
  amount: number;
  balance_after: number;
  order_id: string | null;
  note: string;
  created_at: string;
}

export interface WalletView {
  balance: number;
  transactions: WalletTransactionView[];
}

function mapTransaction(row: typeof walletTransactions.$inferSelect): WalletTransactionView {
  return {
    id: row.id,
    type: row.type as WalletTransactionType,
    amount: row.amount,
    balance_after: row.balanceAfter,
    order_id: row.orderId ?? null,
    note: row.note,
    created_at: row.createdAt.toISOString(),
  };
}

export async function getWallet(db: Db, userId: string, limit = 20): Promise<WalletView> {
  const [wallet] = await db
    .select({ balance: wallets.balance })
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);

  const txRows = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.userId, userId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(Math.max(1, Math.min(limit, 100)));

  return {
    balance: wallet?.balance ?? 0,
    transactions: txRows.map(mapTransaction),
  };
}

export async function topupWallet(
  db: Db,
  userId: string,
  amount: number,
  note = 'Wallet top-up',
  now = new Date(),
): Promise<{ balance: number; transaction: WalletTransactionView }> {
  if (!Number.isInteger(amount) || amount < 1 || amount > 20000) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Top-up amount must be a whole number between ₹1 and ₹20,000.',
      'Pass an integer amount between 1 and 20000.',
      400,
    );
  }

  return db.transaction(async (tx) => {
    await tx
      .insert(wallets)
      .values({ userId, balance: 0, updatedAt: now })
      .onConflictDoNothing({ target: wallets.userId });

    const [updated] = await tx
      .update(wallets)
      .set({
        balance: sql`${wallets.balance} + ${amount}`,
        updatedAt: now,
      })
      .where(eq(wallets.userId, userId))
      .returning();

    if (!updated) throw new Error('Failed to update wallet');

    const [txRow] = await tx
      .insert(walletTransactions)
      .values({
        userId,
        type: 'CREDIT',
        amount,
        balanceAfter: updated.balance,
        note: note.trim() || 'Wallet top-up',
        createdAt: now,
      })
      .returning();

    if (!txRow) throw new Error('Failed to record wallet transaction');

    return {
      balance: updated.balance,
      transaction: mapTransaction(txRow),
    };
  });
}

export async function debitWalletTx(
  tx: WalletTx,
  userId: string,
  amount: number,
  orderId: string,
  note: string,
  now = new Date(),
): Promise<number> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Debit amount must be positive.', 'Check order total.', 400);
  }

  await tx
    .insert(wallets)
    .values({ userId, balance: 0, updatedAt: now })
    .onConflictDoNothing({ target: wallets.userId });

  const [updated] = await tx
    .update(wallets)
    .set({
      balance: sql`${wallets.balance} - ${amount}`,
      updatedAt: now,
    })
    .where(and(eq(wallets.userId, userId), gte(wallets.balance, amount)))
    .returning();

  if (!updated) {
    const [existing] = await tx
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.userId, userId))
      .limit(1);
    const available = existing?.balance ?? 0;
    const shortfall = Math.max(1, amount - available);
    throw new AppError(
      'INSUFFICIENT_BALANCE',
      `Insufficient wallet balance: ₹${available} available, ₹${amount} required.`,
      `Add ₹${shortfall} to your wallet or choose Direct Pay (UPI) / Pay on Delivery.`,
      409,
    );
  }

  await tx.insert(walletTransactions).values({
    userId,
    type: 'DEBIT',
    amount,
    balanceAfter: updated.balance,
    orderId,
    note,
    createdAt: now,
  });

  return updated.balance;
}

export async function refundWalletTx(
  tx: WalletTx,
  userId: string,
  amount: number,
  orderId: string,
  note: string,
  now = new Date(),
): Promise<number> {
  if (!Number.isInteger(amount) || amount <= 0) {
    return 0;
  }

  await tx
    .insert(wallets)
    .values({ userId, balance: 0, updatedAt: now })
    .onConflictDoNothing({ target: wallets.userId });

  const [updated] = await tx
    .update(wallets)
    .set({
      balance: sql`${wallets.balance} + ${amount}`,
      updatedAt: now,
    })
    .where(eq(wallets.userId, userId))
    .returning();

  if (!updated) throw new Error('Failed to refund wallet');

  await tx.insert(walletTransactions).values({
    userId,
    type: 'REFUND',
    amount,
    balanceAfter: updated.balance,
    orderId,
    note,
    createdAt: now,
  });

  return updated.balance;
}
