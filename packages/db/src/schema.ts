import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const dietEnum = pgEnum('diet', ['veg', 'jain', 'eggetarian', 'nonveg']);
export const dishVegTypeEnum = pgEnum('dish_veg_type', ['veg', 'egg', 'nonveg']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').unique(),
  passwordHash: text('password_hash'),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  diet: dietEnum('diet').notNull().default('veg'),
  allergens: text('allergens').array().notNull().default(sql`'{}'::text[]`),
  budget: integer('budget').notNull().default(500),
  city: text('city').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

export const apiTokens = pgTable(
  'api_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    label: text('label').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [index('api_tokens_user_id_idx').on(table.userId)],
);

export const restaurants = pgTable(
  'restaurants',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    cuisines: text('cuisines').array().notNull(),
    rating: doublePrecision('rating').notNull(),
    opensAt: text('opens_at').notNull(),
    closesAt: text('closes_at').notNull(),
    isOpen: boolean('is_open').notNull(),
    priceBand: integer('price_band').notNull(),
    description: text('description').notNull(),
    injectionFlag: boolean('injection_flag').notNull().default(false),
  },
  (table) => [index('restaurants_city_idx').on(table.city)],
);

export const dishes = pgTable(
  'dishes',
  {
    id: text('id').primaryKey(),
    restaurantId: text('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    cuisine: text('cuisine').notNull(),
    dietClass: dishVegTypeEnum('diet_class').notNull(),
    jain: boolean('jain').notNull().default(false),
    spiceLevel: integer('spice_level').notNull(),
    allergens: text('allergens').array().notNull().default(sql`'{}'::text[]`),
    allergensKnown: boolean('allergens_known').notNull().default(true),
    price: integer('price').notNull(),
    prepMin: integer('prep_min').notNull(),
    rating: doublePrecision('rating').notNull(),
  },
  (table) => [
    index('dishes_restaurant_id_idx').on(table.restaurantId),
    index('dishes_price_idx').on(table.price),
    index('dishes_allergens_gin_idx').using('gin', table.allergens),
  ],
);

export const carts = pgTable('carts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  restaurantId: text('restaurant_id').references(() => restaurants.id, { onDelete: 'set null' }),
  excludeAllergens: text('exclude_allergens').array().notNull().default(sql`'{}'::text[]`),
  maxBudget: integer('max_budget'),
  groupCode: text('group_code'),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.cartId, table.dishId] }),
    check('cart_items_quantity_check', sql`${table.quantity} >= 1 AND ${table.quantity} <= 20`),
  ],
);

export interface ConfirmationItemSnapshot {
  dishId: string;
  name: string;
  price: number;
  quantity: number;
}

export const confirmations = pgTable(
  'confirmations',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cartHash: text('cart_hash').notNull(),
    items: jsonb('items').$type<ConfirmationItemSnapshot[]>().notNull(),
    total: integer('total').notNull(),
    highValue: boolean('high_value').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    orderId: uuid('order_id'),
  },
  (table) => [index('confirmations_user_id_idx').on(table.userId)],
);

export interface OrderSchedule {
  PLACED: string;
  ACCEPTED: string;
  PREPARING: string;
  OUT_FOR_DELIVERY: string;
  DELIVERED: string;
}

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    restaurantId: text('restaurant_id')
      .notNull()
      .references(() => restaurants.id),
    total: integer('total').notNull(),
    status: text('status').notNull(),
    etaMin: integer('eta_min').notNull(),
    schedule: jsonb('schedule').$type<OrderSchedule>().notNull(),
    addressSnapshot: text('address_snapshot').notNull(),
    groupCode: text('group_code'),
    paymentMethod: text('payment_method').notNull().default('cod'),
    paymentStatus: text('payment_status').notNull().default('PENDING'),
    placedAt: timestamp('placed_at', { withTimezone: true }).defaultNow().notNull(),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (table) => [index('orders_user_placed_idx').on(table.userId, table.placedAt)],
);

export const orderItems = pgTable(
  'order_items',
  {
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    dishId: text('dish_id').notNull(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.dishId] })],
);

export interface ChatSessionState {
  pendingConfirmationId?: string;
  pendingHighValue?: boolean;
  highValueConfirmed?: boolean;
  askedQuestion?: string;
}

export const chatSessions = pgTable(
  'chat_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    state: jsonb('state').$type<ChatSessionState>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('chat_sessions_user_id_idx').on(table.userId)],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => chatSessions.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: jsonb('content').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('messages_session_id_idx').on(table.sessionId, table.createdAt)],
);

export const rateEvents = pgTable(
  'rate_events',
  {
    id: serial('id').primaryKey(),
    key: text('key').notNull(),
    at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('rate_events_key_at_idx').on(table.key, table.at)],
);

export const groupCarts = pgTable(
  'group_carts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    hostUserId: uuid('host_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    restaurantId: text('restaurant_id').references(() => restaurants.id, { onDelete: 'set null' }),
    strictestDiet: dietEnum('strictest_diet').notNull().default('nonveg'),
    excludedAllergens: text('excluded_allergens').array().notNull().default(sql`'{}'::text[]`),
    status: text('status').notNull().default('OPEN'),
    orderId: uuid('order_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('group_carts_host_idx').on(table.hostUserId)],
);

export const groupCartItems = pgTable(
  'group_cart_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupCartId: uuid('group_cart_id')
      .notNull()
      .references(() => groupCarts.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    addedByUserId: uuid('added_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addedByName: text('added_by_name').notNull(),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('group_cart_items_cart_idx').on(table.groupCartId),
    check('group_cart_items_quantity_check', sql`${table.quantity} >= 1 AND ${table.quantity} <= 20`),
  ],
);

export const wallets = pgTable(
  'wallets',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    balance: integer('balance').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [check('wallets_balance_non_negative', sql`${table.balance} >= 0`)],
);

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    amount: integer('amount').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('wallet_tx_user_created_idx').on(table.userId, table.createdAt),
    check('wallet_tx_amount_positive', sql`${table.amount} > 0`),
  ],
);
