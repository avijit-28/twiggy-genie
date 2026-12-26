# Database (Postgres)

Field names from the dataset are **assumed** until `data/README` is read. `seed/mapping.ts` is the only place that knows them.

| Table | Columns |
|---|---|
| `users` | id uuid pk, email unique null, password_hash null, name, created_at |
| `profiles` | user_id pk fk, diet enum(veg, jain, eggetarian, nonveg), allergens text[], budget int, city, address, lat, lng |
| `sessions` | token_hash pk, user_id fk, expires_at |
| `api_tokens` | id, user_id fk, token_hash unique, label, expires_at, revoked_at |
| `restaurants` | id pk, name, city, lat, lng, cuisines text[], rating, opens_at, closes_at, is_open, description, injection_flag bool |
| `dishes` | id pk, restaurant_id fk, name, cuisine, diet_class enum(veg, egg, nonveg), jain bool, spice_level int, allergens text[], allergens_known bool, price int, prep_min int, rating |
| `carts` | id, user_id unique fk, restaurant_id null, exclude_allergens text[], max_budget int null, version int, updated_at |
| `cart_items` | cart_id fk, dish_id fk, quantity int check 1..20, pk(cart_id, dish_id) |
| `confirmations` | id (random, 128-bit), user_id fk, cart_hash, items jsonb, total int, high_value bool, expires_at, used_at null, order_id null |
| `orders` | id, user_id fk, restaurant_id fk, total int, status, payment_method (`cod`\|`wallet`\|`direct_upi`), payment_status (`PENDING`\|`PAID`\|`REFUNDED`), eta_min, schedule jsonb, address_snapshot, placed_at, cancelled_at |
| `order_items` | order_id fk, dish_id, name, price, quantity (snapshots) |
| `wallets` | user_id pk fk, balance int check >= 0, updated_at |
| `wallet_transactions` | id uuid pk, user_id fk, type (`CREDIT`\|`DEBIT`\|`REFUND`), amount int check > 0, balance_after int, order_id nullable fk, note, idempotency_key unique, created_at |
| `chat_sessions` | id, user_id fk, state jsonb (pending confirmation, asked question) |
| `messages` | id, session_id fk, role, content jsonb, created_at |
| `rate_events` | key, at |

Indexes: `restaurants(city)`, `dishes(restaurant_id)`, `dishes(price)`, `orders(user_id, placed_at desc)`, GIN on `dishes.allergens`.

`cart_hash` = SHA-256 of restaurant id, sorted `(dish_id, quantity, price)` and total.

Consuming a confirmation, inside one transaction:
```sql
UPDATE confirmations SET used_at = now()
 WHERE id = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > now()
RETURNING *;   -- zero rows: refuse
```
The row lock means two parallel calls cannot both succeed. If a later check fails, the transaction rolls back and the id stays unused.
