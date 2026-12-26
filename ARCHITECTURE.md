# Architecture

## Stack
| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One set of types from database to UI |
| Server | Node 22 + Express | Hosts REST, `/mcp` and chat in one process |
| MCP | `@modelcontextprotocol/server` + `/node`, `/client` (SDK v2), Zod 4 | Typed input and output schemas; serves older and 2026-07-28 clients |
| Database | Postgres (Neon) + Drizzle | Transactions for order placement |
| Web | React + Vite + Tailwind | Static build served by Express, same origin |
| Agent | Vercel AI SDK, tool loop | Streaming and tool-call events built in |
| LLM | Gemini Flash-class (primary), Groq (fallback), set by env | Free tiers, tool calling |
| Tests | Vitest | |
| Host | One Render web service + Neon | One deploy, one URL |

## System
```mermaid
flowchart LR
  EXT[Claude Desktop / Cursor / Inspector] -->|Streamable HTTP + Bearer| MCP
  WEB[Genie web app] -->|cookie, SSE| CHAT[/api/chat/]
  WEB -->|REST| REST[/api/*/]
  subgraph server[One Node service]
    CHAT --> AGENT[Genie agent + consent gate]
    AGENT -->|MCP client, same /mcp| MCP[MCP server]
    MCP --> CORE[core: search, cart, orders, guardrails]
    REST --> CORE
    SIM[Order simulator] --> CORE
  end
  CORE --> DB[(Postgres)]
  AGENT --> LLM[LLM API]
  SIM -->|status events| WEB
```

Rule: **REST and MCP are thin adapters. All business logic and every safety check live in `core`.** No path can skip a guardrail.

Genie calls `/mcp` as a real MCP client, so the web agent and external assistants behave the same.

## Order flow
```mermaid
sequenceDiagram
  participant U as User
  participant A as Agent
  participant S as MCP server
  participant D as DB
  U->>A: spicy veg under ₹300, 30 min, no peanuts
  A->>S: search_restaurants
  A->>S: get_menu
  A->>S: add_to_cart
  S->>D: guardrails, then write cart
  A->>S: preview_order
  S->>D: store confirmation (cart hash, total, expiry)
  A-->>U: cart preview, "Place it?"
  U->>A: yes
  Note over A: consent gate: explicit yes, in a later turn
  A->>S: place_order(confirmation_id)
  S->>D: one transaction: consume, re-check, create order
  S-->>A: order PLACED
```

## Order lifecycle
`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, plus `CANCELLED` from `PLACED` or `ACCEPTED`.

On placement the server stores the planned time of each step. Current status is derived from those times, so a restart or cold start cannot lose progress. A 2-second ticker persists transitions and pushes them over SSE. `SIM_SPEED` compresses time for demos (default: 1 simulated minute = 2 seconds).

## Code layout
```
apps/
  server/src/  index.ts  app.ts  env.ts  middleware/{auth,security}.ts  rest/  mcp/  agent/{genie,consent}.ts  sim/
  web/src/     pages/{*,landing.css,auth.css,home.css,appPages.css}  components/{Layout,OrderTrackingMap,CartPanel,RevealOnScroll,...}.tsx  lib/
packages/
  core/src/    auth.ts  chat.ts  geo.ts  wallet.ts  search.ts  eta.ts  cart.ts  confirm.ts  orders.ts  groupCart.ts  rateLimit.ts  guardrails/
  db/src/      schema.ts  client.ts  migrate.ts  migrations/  seed/{load,mapping}.ts
  shared/src/  schemas.ts  errors.ts   # Zod schemas and error codes used by MCP, REST and web
evals/         run.ts  cases.ts  check.ts  results/
data/          dataset from the brief
```

## Data Model
Full schema details live in [docs/DATABASE.md](docs/DATABASE.md) and `packages/db/src/schema.ts`. The Postgres database contains 16 tables:
- **Identity & Auth:** `users`, `profiles` (diet enum, `allergens[]`, budget, city, address, lat/lng), `sessions` (cookie auth), `api_tokens` (hashed bearer tokens for `/mcp`).
- **Catalog:** `restaurants` (with `is_open`, `opens_at`/`closes_at`, `injection_flag`, and `description` kept server-side only), `dishes` (`diet_class`, `jain`, `spice_level`, `allergens[]`, `allergens_known`, `price`, `prep_min`).
- **Ordering & Cart:** `carts` (one per user, single-restaurant constraint, optional `group_code`), `cart_items` (quantity 1–20), `confirmations` (128-bit ID, `cart_hash` SHA-256, `items` snapshot, `total`, `high_value`, `expires_at`, `used_at`), `orders` (`status`, `payment_method`, `payment_status`, `eta_min`, `schedule` timestamps, `address_snapshot`, optional `group_code`), `order_items`, `wallets` (`balance >= 0`), `wallet_transactions` (append-only `CREDIT`/`DEBIT`/`REFUND` ledger), `group_carts` (shareable `code`, `order_id`, strictest diet & unioned allergens), `group_cart_items`.
- **Agent & Safety:** `chat_sessions` (stores `pendingConfirmationId` and turn state for the consent gate), `messages`, `rate_events`.

## Key Architectural Trade-offs
See [docs/DECISIONS.md](docs/DECISIONS.md) for the full decision log:
1. **Single Node service for REST, `/mcp`, chat, and static web:** Simplifies deployment (one Render URL, zero CORS/cookie friction) and lets Genie talk to `/mcp` over loopback, at the cost of scaling web and API together.
2. **DB-backed `confirmation_id` + runtime consent gate:** Prompts can be overridden by injections or model drift; binding `place_order` to a single-use, expiring Postgres row (`cart_hash` verified in a transaction) plus a multi-turn consent gate in `consent.ts` guarantees no unapproved or stale order can be placed.
3. **Never returning `restaurants.description` to tools or APIs:** Eliminates the prompt-injection surface from the dataset's 8 poisoned descriptions at the cost of slightly plainer restaurant metadata.
4. **Fail-closed allergen & diet guardrails:** Dishes with missing/unrecognized allergen metadata are blocked (`ALLERGEN_BLOCKED`) rather than assumed safe.
5. **Timestamp-derived order lifecycle:** Storing the planned transition schedule on order creation lets status survive server restarts and cold starts without a separate job queue.
6. **Menu-price-only totals:** Omits delivery fees and taxes so user/eval budget checks match menu prices deterministically.

## Key calculations
- **ETA (min)** = longest `prep_time` in the cart + `haversine_km(user, restaurant) / 20 km/h × 60`, rounded up. Search uses the dish or the restaurant's typical prep time. Replace with the dataset README formula if it gives one.
- **Total** = Σ price × quantity. No delivery fee or tax unless the dataset defines them, so budget checks match the menu prices.
- **Open** = dataset open flag or opening hours, evaluated in Asia/Kolkata.

## Failure behaviour
| Failure | Behaviour |
|---|---|
| LLM rate limit or timeout | Retry once, switch to fallback model, then a plain apology. Cart is kept. |
| Network retry of `place_order` | Confirmation already used, so no second order |
| Cart changed after preview | `CART_CHANGED`, preview again |
| Restaurant closed between preview and place | `RESTAURANT_CLOSED`, no order |
| Missing allergen or diet data | Treated as unsafe |
