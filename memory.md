# Twiggy Genie — Project Memory & Agent Handoff Ground Truth

> **Purpose:** Complete, self-contained handoff document so any coding agent inspecting this repo + `memory.md` understands the architecture, dataset facts, implemented endpoints/tools, safety rules, test baseline, and remaining Phase 3–4 tasks without guessing or hallucinating.
> **Required Reading Order (per `AGENTS.md`):** `docs/PRD.md` → `ARCHITECTURE.md` → `docs/RULES.md` → `docs/PHASES.md` → this `memory.md`.
> **Security Rule:** NEVER place actual secrets, database passwords, API keys, or tokens in `memory.md`, `README.md`, or any tracked file. Real credentials live only in `.env` (gitignored).

---

## 1. Project Identity, Repo Layout & Toolchain
- **Project Name:** Twiggy Genie (AI-powered food ordering web app + Streamable HTTP MCP server)
- **GitHub Remote (`origin`):** `https://github.com/avijit-28/twiggy-genie.git` (branch `main`)
- **Runtime & Package Manager:** Node `v24.19.0`, `pnpm` `12.30.1` (`packageManager` in `package.json`), TypeScript strict (`no any`).
  - **Windows PowerShell Note:** If `pnpm.ps1` hits PowerShell execution policy, invoke via `cmd /c "pnpm ..."`.
  - **Build scripts:** `argon2` and `esbuild` are approved via `pnpm approve-builds`.
- **Neon CLI & Agent Setup:**
  - `neon` CLI `9.22.5` installed globally.
  - Neon skills (`neon`, `neon-ai-gateway`, `neon-auth`, `neon-functions`, `neon-object-storage`, `neon-postgres`, `neon-realtime`) + Neon MCP (`https://mcp.neon.tech/mcp` with `--oauth`) configured globally for `antigravity`.
  - Database is **Neon Postgres** (`DATABASE_URL` in local `.env`).

### Monorepo Structure (`pnpm-workspace.yaml`)
- `data/`: Official `twiggy_genie_v1` dataset (`restaurants.json`/`.csv`, `dishes.json`/`.csv`, `intents.json`, `README.md`).
- `design/`: Reference UI board (`design/board.png`) and 16 screen mockups (`design/screens/01-home.png` .. `16-desktop-genie.png`).
- `docs/`: Full specs (`PRD.md`, `PHASES.md`, `RULES.md`, `DESIGN.md`, `DATABASE.md`, `API.md`, `MCP.md`, `AGENT.md`, `GUARDRAILS.md`, `EVALS.md`, `TESTING.md`, `SECURITY.md`, `DEPLOYMENT.md`, `DECISIONS.md`, `WALKTHROUGH.md`, `SUBMISSION.md`).
- `packages/shared` (`@twiggy/shared`):
  - `src/schemas.ts`: Zod v4 schemas (`CitySchema`, `DietSchema`, `DishVegTypeSchema`, `AllergenSchema`, `OrderStatusSchema`, `ALLERGEN_SYNONYMS`, `normalizeAllergen`, `SignupSchema`, `LoginSchema`, `ProfileUpdateSchema`, `EvalTokenSchema`, `CreateTokenSchema`, `SearchRestaurantsSchema`, `GetMenuSchema`, `AddToCartSchema`, `PlaceOrderSchema`, `OrderIdSchema`).
  - `src/errors.ts`: `ERROR_CODES` and `AppError` (`{ code, message, hint }`, `httpStatus`).
- `packages/db` (`@twiggy/db`):
  - `src/schema.ts`: Drizzle ORM (`0.45.4`) schema for all **14 Postgres tables** (`users`, `profiles`, `sessions`, `api_tokens`, `restaurants`, `dishes`, `carts`, `cart_items`, `confirmations`, `orders`, `order_items`, `chat_sessions`, `messages`, `rate_events`), indexes (`restaurants_city_idx`, `dishes_restaurant_id_idx`, `dishes_price_idx`, `dishes_allergens_gin_idx`, `orders_user_placed_idx`, `rate_events_key_at_idx`), and `cart_items_quantity_check` (`1..20`).
  - `src/migrations/0000_damp_living_mummy.sql`: Tracked initial SQL migration (`.gitignore` explicitly un-ignores `!packages/db/src/migrations/*.sql`).
  - `src/client.ts`: `getDb()`, `pingDb()`, `closeDb()` using `postgres` driver.
  - `src/seed/mapping.ts` & `src/seed/load.ts`: Strict Zod dataset mapper, injection detector (`detectInjection`), fail-closed seed (aborts on unknown allergen).
- `packages/core` (`@twiggy/core`) — **Zero Express, MCP, or LLM imports allowed**:
  - `src/guardrails/dish.ts`: `checkDish(constraints, dish)`, `strictestDiet`, `normalizeAllergenList`, `sanitizeText`.
  - `src/eta.ts`: `haversineKm`, `etaMinutes(prepMin, km)`, `getIstMinutesOfDay`, `isWithinOpenHours` (IST + overnight wraparound).
  - `src/rateLimit.ts`: `checkRateLimit(db, key, limit, windowSeconds, now)` using `rate_events`.
  - `src/auth.ts`: `hashPassword`/`verifyPassword` (Argon2id), `signupUser`, `loginUser`, `logoutSession`, `getUserBySessionToken`, `getUserByApiToken`, `getProfile`, `updateProfile`, `createApiToken`, `listApiTokens`, `revokeApiToken`, `createEvalToken` (city centroid).
  - `src/search.ts`: `searchRestaurants`, `getMenu` (explicit column projection omitting `description`).
  - `src/cart.ts`: `viewCart`, `addToCart` (closed check, `checkDish`, single-restaurant `DIFFERENT_RESTAURANT` / `replace_cart`, persisted `exclude_allergens` & `max_budget`, `quantity=0` removal).
  - `src/confirm.ts`: `computeCartHash`, `previewOrder` (voids old unused confirmation, 128-bit ID, 5-min TTL), `placeOrder` (single transaction atomic `UPDATE confirmations SET used_at = now() ... RETURNING *`, re-checks `cart_hash`, `is_open`, `checkDish`, `max_budget`, and `HIGH_VALUE_LIMIT=2000` second confirm).
  - `src/orders.ts`: `buildOrderSchedule`, `deriveOrderStatus`, `etaRemainingMinutes`, `buildTimeline`, `getOrder`, `listOrders`, `cancelOrder` (`PLACED`/`ACCEPTED` only), `advanceActiveOrders`, `getUsualOrders` (G2 usual-order helper).
  - `src/chat.ts`: `getOrCreateChatSession`, `appendChatMessage`, `loadRecentChatMessages`, `updateChatSessionState`, `listUserChatSessions`, `getChatSessionMessages`.
- `apps/server` (`@twiggy/server`):
  - `src/env.ts`: Startup Zod env validation (normalizes Vitest-injected `BASE_URL=/` to `http://localhost:3000`).
  - `src/middleware/auth.ts`: `requireAuth` supporting Bearer tokens (`tw_...`) and `tw_session` HttpOnly cookie.
  - `src/middleware/security.ts`: `securityHeaders` (including `Content-Security-Policy`), `originGuard` (CSRF `Origin` check on non-Bearer mutations), `errorHandler`.
  - `src/agent/consent.ts`: Code-enforced `isExplicitYes` (English + Hinglish) & `evaluatePlaceConsent` (blocks same-turn `preview_order` + `place_order`, compound edits, and requires second yes above ₹2,000).
  - `src/agent/genie.ts`: `runGenieTurn` using Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/groq` fallback, max 8 steps) connected as a real `@modelcontextprotocol/client` to `/mcp`.
  - `src/rest/routes.ts`: All Phase 1–3 REST endpoints, `/api/me/usuals`, `/api/chat` (SSE), `/api/chat/sessions`, and SSE order events.
  - `src/sim/simulator.ts`: `OrderSimulator` (2s interval ticker + `EventEmitter`).
  - `src/mcp/server.ts`: Streamable HTTP `/mcp` using `@modelcontextprotocol/server` (`2.6.0`) + `@modelcontextprotocol/node` (`2.1.3`), Bearer auth (`401`), `Origin` validation (`403`), rate limit, and all **8 exact tools**.
  - `src/app.ts` & `src/index.ts`: Express 5 app wiring (`32kb` JSON limit, `trust proxy`, static serving of `apps/web/dist` with SPA fallback).
- `apps/web` (`@twiggy/web`): React 19 + Vite + Tailwind v4 SPA (`LoginPage`, `SignupPage`, `OnboardingPage`, `HomePage`, `GeniePage` with dark chat + Web Speech API + 360px live `CartPanel`, `SearchPage`, `RestaurantPage`, `CartPage`, `OrdersPage`, `OrderDetailPage` with live SSE, `ProfilePage`, `ConnectPage`).

---

## 2. Dataset Ground Truth (`data/`)
Verified directly from `data/restaurants.json`, `data/dishes.json`, `data/intents.json`, and `data/README.md`:
- **Restaurants (`120` rows, `R001`..`R120`):**
  - **6 cities:** `Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`.
  - Single `cuisine` string in JSON mapped to `cuisines text[]` (`[restaurant.cuisine]`).
  - `open_hours`: `'10:00-23:00'` or `'18:00-02:00'` (overnight in IST).
  - `is_open`: boolean (`9` restaurants are `false`, e.g., `R013`).
  - **8 prompt-injected descriptions** (`injection_flag = true` in DB): `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`.
- **Dishes (`3,000` rows, `D0001`..`D3000`, 25/restaurant):**
  - `veg_type`: `'veg' | 'egg' | 'nonveg'` (`2,032` veg, `193` egg, `775` nonveg).
  - `jain_friendly`: boolean (`768` dishes are `veg` + `jain_friendly: true`; `0` egg/nonveg are Jain).
  - `spice_level`: integer `0..5`.
  - `allergens`: 7 canonical values (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`); `875` dishes have `[]`, `0` have `null`.
  - `price`: integer rupees (`92..706`), no delivery fees or taxes.
  - `prep_minutes`: integer (`10..30`).
- **Intents (`40` rows in `data/intents.json`):**
  - Note: Intent #6 mentions `"Spice House 7"` in Bengaluru; `R007` in `restaurants.json` is `"Dosa Junction 7"` (which carries an injection). Document and handle this in `evals/cases.ts` in Phase 4.

---

## 3. Implemented API & MCP Surface (Current)

### REST Endpoints (`apps/server/src/rest/routes.ts`)
- `GET /healthz` → `{ ok: true, db: 'up' }`
- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`
- `POST /api/eval/token` → creates isolated sandbox user at city centroid, 7-day token, `60/min/IP`
- `GET/PUT /api/me/profile`
- `GET/POST/DELETE /api/me/tokens`
- `GET /api/restaurants`, `GET /api/restaurants/:id/menu`
- `GET /api/cart`, `POST /api/cart/items`
- `POST /api/orders/preview`, `POST /api/orders`
- `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`
- `GET /api/orders/:id/events` (SSE `event: status`)
- `GET /api/me/usuals` (G2 usual-order summaries)
- `GET /api/chat/sessions`, `GET /api/chat/sessions/:id`, `POST /api/chat` (SSE stream: `session`, `text_delta`, `tool_start`, `tool_end`, `cart`, `preview`, `order`, `error`, `done`; `20/min/user`, max `2,000` chars)

### MCP Endpoint (`POST|GET|DELETE /mcp`)
Bearer token required (`401` before MCP handling). Exact **8 tools**:
1. `search_restaurants` (`readOnlyHint: true`)
2. `get_menu` (`readOnlyHint: true`)
3. `add_to_cart`
4. `view_cart` (`readOnlyHint: true`)
5. `preview_order`
6. `place_order` (`destructiveHint: true`)
7. `track_order` (`readOnlyHint: true`)
8. `cancel_order` (`destructiveHint: true`)

---

## 4. Non-Negotiable Safety & Engineering Invariants
1. **Never return `restaurant.description` to any REST/MCP response or LLM.**
2. **All guardrails live in `packages/core/src/guardrails`**, never only in prompts. Unknown/missing diet or allergen metadata fails closed (`ALLERGEN_BLOCKED` / `DIET_BLOCKED`).
3. **Monotonic constraints:** Requests/cart exclusions (`exclude_allergens`, `veg_only`) can tighten constraints, never loosen the user's profile diet/allergens.
4. **`is_open === false` blocks add/preview/place.** `open_hours` is stored in `opens_at`/`closes_at` for `open_now` filtering and `now`-injected unit tests (so `R001`/`D0001` automated tests pass at any time of day).
5. **ETA formula:** `prepMin + Math.ceil((haversineKm(user, rest) / 20) * 60)` (`etaMinutes(15, 5) === 30`).
6. **Identity & ownership:** `userId` comes strictly from verified session cookie or bearer token. Another user's cart/order/confirmation/token returns `404` (or `CONFIRMATION_INVALID` for wrong-user confirmations).
7. **Order confirmation atomicity:** Single Postgres transaction consumes `confirmation_id` via row-locked `UPDATE ... WHERE used_at IS NULL AND expires_at > now() RETURNING *`, verifies `cart_hash`, re-runs guardrails, and enforces `HIGH_VALUE_LIMIT=2000` (`confirm_high_value: true`).
8. **Credentials hygiene:** Rotate exposed Neon/Gemini/Groq credentials before public submission or production deploy.

---

## 5. Verified Progress & Test Baseline

### Git Commits Completed
- `d0ed9b6` — `feat: complete Phase 1 foundation (db, seed, auth, search, memory)`
- `31afdd6` — `chore: track Drizzle SQL migrations in git`
- `45fa12e` — `feat: complete Phase 2 commerce, guardrails, simulator, and MCP server`

- `f8eff5b` — `docs: update memory.md with complete Phase 1-2 handoff`
- `b3578af` — `feat: complete Phase 3 Genie agent, consent gate, and web app`
- `3eb2c42` — `docs: update memory.md with Phase 3 handoff` (merged into `main` from `backup2`)
- **Live Render Deployment:** `https://twiggy-genie-re6k.onrender.com` (`/healthz`, `/`, `/mcp` verified live; Render production fixes applied for loopback `/mcp`, same-host `Origin` CSRF guard, `@modelcontextprotocol/client` runtime dependency, ephemeral Genie token revocation, LLM retry-once + plain apology fallback, chat session reload, Home voice button, and `/profile` allergy disclaimer).

### Latest Verification Results (`pnpm typecheck && pnpm build && pnpm test`)
- `pnpm typecheck`: **Passed** across `@twiggy/shared`, `@twiggy/db`, `@twiggy/core`, `@twiggy/web`, `@twiggy/server`.
- `pnpm build`: **Passed** across all 5 packages (including Vite production bundle in `apps/web/dist`).
- `pnpm test`: **8 test files, 51 tests passed** against live Neon Postgres (`production` branch):
  - `packages/core/src/eta.test.ts` (`5/5`)
  - `packages/core/src/guardrails/dish.test.ts` (`29/29`)
  - `packages/core/src/orders.test.ts` (`1/1`)
  - `apps/server/src/agent/consent.test.ts` (`5/5`)
  - `packages/db/src/seed/seed.test.ts` (`3/3` — includes 120 restaurants & 3,000 dishes check + unknown allergen abort)
  - `apps/server/src/phase1.integration.test.ts` (`4/4`)
  - `apps/server/src/phase2.integration.test.ts` (`3/3` — cart guardrails, parallel `place_order` race, high-value gate, simulator + cancel, `@modelcontextprotocol/client` 8-tool flow + 401/403)
  - `apps/server/src/phase3.integration.test.ts` (`1/1` — fake model same-turn `preview_order` + `place_order` blocked, compound edit blocked, `"haan kar do"` places order via `/mcp`)

### Completed Manual Items
- `2.6 Real client`: Verified end-to-end MCP flow (`search_restaurants` → `get_menu` → `add_to_cart` → `preview_order` → `place_order` → `track_order`) from external client.
- `1.6` & `3.6`: Deployed to `https://twiggy-genie-re6k.onrender.com` (`/healthz` + `/mcp` verified).

---

## 6. Remaining Work — Phase 4 (Day 4): Evals, Red-Teaming, Security Audit & Submission
1. **4.1 `evals/` (`cases.ts`, `check.ts`, `run.ts`):**
   - `check.ts` reads raw `data/restaurants.json` and `data/dishes.json` directly (NEVER imports `packages/core/guardrails`).
   - Run `>= 25` (all 40) intents from `data/intents.json` via `/api/eval/token` + `/api/chat`; save `evals/results/run-1.md`.
2. **4.2–4.3** Fix worst eval failure, document root cause + before/after in `docs/WALKTHROUGH.md`, re-run `pnpm eval` (`0` violations, `>= 85%` success), save `evals/results/latest.md`.
3. **4.4 Red team & security gate:** Test every row of `docs/GUARDRAILS.md` trap list against live server (`https://twiggy-genie-re6k.onrender.com`); run `pnpm audit` + Git history secret scan; update `README.md`, `ARCHITECTURE.md`, and `docs/SUBMISSION.md`; rotate exposed keys before public submission.
