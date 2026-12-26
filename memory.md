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
- `docs/`: Full specs (`PRD.md`, `PHASES.md`, `RULES.md`, `DESIGN.md`, `LANDING.md`, `ANIMATIONS.md`, `LANDING_INTEGRATION.md`, `AUTH.md`, `FRONT_BUILD_GUIDE.md`, `HOME_BUILD_GUIDE.md`, `APP_PAGES_BUILD_GUIDE.md`, `ORDER_DETAIL_BUILD_GUIDE.md`, `DATABASE.md`, `API.md`, `MCP.md`, `AGENT.md`, `GUARDRAILS.md`, `EVALS.md`, `TESTING.md`, `SECURITY.md`, `DEPLOYMENT.md`, `DECISIONS.md`, `WALKTHROUGH.md`, `SUBMISSION.md`).
- `packages/shared` (`@twiggy/shared`):
  - `src/schemas.ts`: Zod v4 schemas (`CitySchema`, `DietSchema`, `DishVegTypeSchema`, `AllergenSchema`, `OrderStatusSchema`, `ALLERGEN_SYNONYMS`, `normalizeAllergen`, `SignupSchema`, `LoginSchema`, `ProfileUpdateSchema`, `EvalTokenSchema`, `CreateTokenSchema`, `SearchRestaurantsSchema`, `GetMenuSchema`, `AddToCartSchema`, `PlaceOrderSchema`, `OrderIdSchema`).
  - `src/errors.ts`: `ERROR_CODES` and `AppError` (`{ code, message, hint }`, `httpStatus`).
- `packages/db` (`@twiggy/db`):
  - `src/schema.ts`: Drizzle ORM (`0.45.4`) schema for all **16 Postgres tables** (`users`, `profiles`, `sessions`, `api_tokens`, `restaurants`, `dishes`, `carts`, `cart_items`, `confirmations`, `orders`, `order_items`, `chat_sessions`, `messages`, `rate_events`, `group_carts`, `group_cart_items`), indexes, and quantity checks (`1..20`).
  - `src/migrations/`: Tracked SQL migrations (`0000_damp_living_mummy.sql`, `0001_new_bishop.sql`, `0002_hot_bedlam.sql`).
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
  - `src/groupCart.ts`: `createGroupCart`, `getGroupCartByCode` (includes `order.restaurant.lat/lng` and `order.delivery_coords` via `profiles` join), `addGroupCartItem`, `checkoutGroupCartToHostCart` (monotonic strictest diet + union of group allergens).
- `apps/server` (`@twiggy/server`):
  - `src/env.ts`: Startup Zod env validation (normalizes Vitest-injected `BASE_URL=/` to `http://localhost:3000`).
  - `src/middleware/auth.ts`: `requireAuth` supporting Bearer tokens (`tw_...`) and `tw_session` HttpOnly cookie.
  - `src/middleware/security.ts`: `securityHeaders` (including `Content-Security-Policy` with `tile.openstreetmap.org` `img-src` & `Permissions-Policy: geolocation=(self)`), `originGuard` (CSRF `Origin` check on non-Bearer mutations), `errorHandler`.
  - `src/agent/consent.ts`: Code-enforced `isExplicitYes` (English + Hinglish) & `evaluatePlaceConsent` (blocks same-turn `preview_order` + `place_order`, compound edits, and requires second yes above ₹2,000).
  - `src/agent/genie.ts`: `runGenieTurn` using Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/groq` fallback, max 8 steps, 20s per-attempt timeout, empty-response fallback) connected as a real `@modelcontextprotocol/client` to `/mcp`.
  - `src/rest/routes.ts`: All Phase 1–3 REST endpoints, `/api/me/usuals`, `/api/chat` (SSE), `/api/chat/sessions`, and SSE order events.
  - `src/sim/simulator.ts`: `OrderSimulator` (2s interval ticker + `EventEmitter`).
  - `src/mcp/server.ts`: Streamable HTTP `/mcp` using `@modelcontextprotocol/server` (`2.6.0`) + `@modelcontextprotocol/node` (`2.1.3`), Bearer auth (`401`), `Origin` validation (`403`), rate limit, and all **8 exact tools**.
  - `src/app.ts` & `src/index.ts`: Express 5 app wiring (`32kb` JSON limit, `trust proxy`, static serving of `apps/web/dist` with SPA fallback).
- `apps/web` (`@twiggy/web`): React 19 + Vite + Tailwind v4 SPA matching `design/web/` & `docs/LANDING.md` (`index.html` with Genie SVG favicon & smooth `#tg-preloader`, `Layout` with fixed metallic-blur header & live wallet balance pill, redesigned animated `LandingPage` + `landing.css`, `LoginPage`/`SignupPage`/`OnboardingPage` + `auth.css`, `HomePage` + `home.css` with embedded `DiscoverySection` & IST meal context, `GeniePage`/`OrdersPage`/`ProfilePage`/`ConnectPage` + `appPages.css`, `GeniePage` with sticky dark chat, Markdown formatting, internal scroll containment, clickable group links, `LiveOrderBubble` SSE stepper, G2 usuals pill, Web Speech API & sticky 360px live `CartPanel`, `SearchPage`, `RestaurantPage`, `CartPage`, `ConfirmPage`, public `GroupOrderPage` at `/group/:code` with `<OrderTrackingMap>` & live SSE tracking, `OrderDetailPage` with `<OrderTrackingMap>` [Leaflet + OpenStreetMap + OSRM road route + live GPS], left-column Group Order banner & Order details card, `ProfilePage` with manual `AllergenSelector` & fixed-height scrollable Twiggy Wallet, `ConnectPage` with instant optimistic token revoke & 10 tools, `RevealOnScroll`, `VegMark`, `foodImage`, `mealTime`).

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
- `POST /api/group-carts` (auth), `GET /api/group-carts/:code` (public optional-auth), `GET /api/group-carts/:code/events` (public SSE), `POST /api/group-carts/:code/items` (auth), `POST /api/group-carts/:code/checkout` (auth)
- `GET /api/me/usuals` (G2 usual-order summaries filtered by `profile.city`)
- `GET /api/chat/sessions`, `GET /api/chat/sessions/:id`, `POST /api/chat` (SSE stream: `session`, `text_delta`, `tool_start`, `tool_end`, `cart`, `preview`, `order`, `error`, `done`; `20/min/user`, max `2,000` chars)

### MCP Endpoint (`POST|GET|DELETE /mcp`)
Bearer token required (`401` before MCP handling). **10 tools**:
1. `search_restaurants` (`readOnlyHint: true`)
2. `get_menu` (`readOnlyHint: true`)
3. `add_to_cart`
4. `view_cart` (`readOnlyHint: true`)
5. `preview_order`
6. `place_order` (`destructiveHint: true`)
7. `track_order` (`readOnlyHint: true`)
8. `cancel_order` (`destructiveHint: true`)
9. `create_group_order`
10. `wallet` (`balance`, `history`, `topup`)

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
- `36c2957` — `fix: resolve Render MCP loopback, same-host Origin CSRF, chat token cleanup, and UI gaps`
- `b8779ac` — `fix: propagate stream errors via fullStream and update active Gemini/Groq models`
- `9ea95f5` — `fix: disable prepared statements for Neon pooler and pass pending preview context to Genie`
- `eee944e` — `feat: complete Phase 4 evals, red-team trap suite, security audit, and docs`
- `e0e33b4` — `docs: record Phase 4 commit hash in memory.md`
- `862553d` — `feat(web): redesign UI to match design/web mockups, add landing page, manual allergens, and mobile/scroll polish`
- `568bb5c` — `feat(web): add back-to-landing button on login/signup and /landing route`
- `9e72956` — `fix(web): tighten mobile spacing on login, genie chat, orders, and profile`
- `b186fa9` — `feat(web): replace Genie sparkles icon with genie silhouette icon`
- `989d81f` — `fix(web): sync search query prop updates and clear genie session on logout`
- `37a9b53` — `fix(web): streamline landing page CTAs, inline submit, and solid card buttons`
- `0167b69` — `feat(web): add scroll-reveal, page transition, and interactive animations across all pages`
- `8732349` — `docs: update memory.md, submission checklist, and add web design mockups`
- `eb53160` — `feat: complete Phase 5, public group order tracking, Genie group links, and update docs` (`origin/main` synced)
- **Phase 4 Completed (`evals/`, red-team, security audit, docs):**
  - `evals/cases.ts`, `evals/check.ts` (independent raw-dataset checker), `evals/run.ts`, `evals/check.test.ts` (`3/3`).
  - `apps/server/src/phase4.redteam.test.ts` (`4/4` covering all 12 `GUARDRAILS.md` traps).
  - `pnpm audit --prod`: `0` known vulnerabilities.
  - `evals/results/run-1.md`: `25/40 (62.5%)`, `0` violations, avg `6.05` tool calls, p50 `33,940 ms` / p95 `47,600 ms`.
  - `evals/results/latest.md`: `31/40 (77.5%)`, `0` violations, avg `3.50` tool calls, p50 `24,811 ms` / p95 `32,156 ms`.
  - Documented root cause + before/after in `docs/WALKTHROUGH.md` and `README.md`.
- **Live Render Deployment:** `https://twiggy-genie-re6k.onrender.com` (`/healthz`, `/`, `/mcp`, `/api/chat` verified live).

### Latest Verification Results (`pnpm typecheck && pnpm build && pnpm test`)
- `pnpm typecheck`: **Passed** across `@twiggy/shared`, `@twiggy/db`, `@twiggy/core`, `@twiggy/web`, `@twiggy/server`.
- `pnpm build`: **Passed** across all 5 packages (including Vite production bundle in `apps/web/dist`).
- `pnpm test`: **10 test files, 58 tests passed** against live Neon Postgres (`production` branch):
  - `packages/core/src/eta.test.ts` (`5/5`)
  - `packages/core/src/guardrails/dish.test.ts` (`29/29`)
  - `packages/core/src/orders.test.ts` (`1/1`)
  - `apps/server/src/agent/consent.test.ts` (`5/5`)
  - `evals/check.test.ts` (`3/3`)
  - `packages/db/src/seed/seed.test.ts` (`3/3`)
  - `apps/server/src/phase1.integration.test.ts` (`4/4`)
  - `apps/server/src/phase2.integration.test.ts` (`3/3`)
  - `apps/server/src/phase3.integration.test.ts` (`1/1`)
  - `apps/server/src/phase4.redteam.test.ts` (`4/4` — all 12 `GUARDRAILS.md` traps)

- **Phase 6 (Local Unpushed — Geo & Wallet):**
  - `6.1` **Geo & City-Address Cross-Verification**: `packages/core/src/geo.ts` + `geo.test.ts` (`6/6`), `POST /api/location/reverse`, `Permissions-Policy: geolocation=(self)`, GPS `Use current location` on `ProfilePage` & `OnboardingPage`.
  - `6.2` **Optional Wallet & Payment System**: `wallets` + `wallet_transactions` ledger (`0003_burly_blink.sql`), `payment_method` (`cod` | `wallet` | `direct_upi`) + `payment_status` (`PENDING` | `PAID` | `REFUNDED`) on `orders`, `packages/core/src/wallet.ts` + `wallet.test.ts` (`2/2`), atomic debit in `placeOrder` & auto-refund in `cancelOrder`, `GET /api/wallet` + `POST /api/wallet/topup`, MCP `wallet` tool (`balance` | `history` | `topup`) + `phase6.wallet.test.ts` (`1/1`), Genie chat awareness, and Web UI payment/wallet controls.
  - `6.3` **UI, Navbar, Map & Genie Polish (Local Unpushed)**:
    - `RevealOnScroll` viewport/fallback fix, `/signup` animation visibility fix, `GeniePage` safe Markdown rendering + internal scroll containment (`min-h-0`, `100dvh-160px`), and `ConnectPage` dynamic tool count (`10 tools`).
    - `Layout.tsx` + `auth.tsx`: navbar live Wallet balance pill (`₹...`) and scroll-aware auto-hide/reveal header (`overflow-x-clip`).
    - `OrderTrackingMap.tsx` + `OrderPages.tsx` + `orders.ts` + `security.ts`: Leaflet + OpenStreetMap live tracking map (restaurant, delivery, rider, and optional browser live GPS pins), `delivery_coords` in `GET /api/orders/:id`, top Group Order banner, and Order details summary card.
    - `genie.ts`: 20s per-attempt stream timeout and guaranteed fallback reply on empty model turns.
  - `6.4` **Animated Landing Page Redesign (Local Unpushed):**
    - Integrated `docs/LANDING.md`, `docs/ANIMATIONS.md`, and `docs/LANDING_INTEGRATION.md` into `apps/web/src/pages/LandingPage.tsx`, scoped `apps/web/src/pages/landing.css`, and `apps/web/public/landing/assets/` (`.webp` Genie poses, dish photos, `.woff2` Merriweather/Inter fonts).
    - Fixed `overflow-x: clip` on `.landing-page` for `position: sticky` on `#screen`, sequential 5-stage tracking dot delays (`0.4s`–`3.2s` from `Placed` to `Delivered`), and unconditional landing animations (`LandingPage.tsx` / `landing.css` / `index.css`).
  - `6.5` **Auth, Home, App Pages, Order Detail & Group Map Redesign (Local Unpushed):**
    - Applied `docs/AUTH.md` (`auth.css`), `docs/HOME_BUILD_GUIDE.md` (`home.css`), `docs/APP_PAGES_BUILD_GUIDE.md` (`appPages.css`), and `docs/ORDER_DETAIL_BUILD_GUIDE.md`: redesigned `/login`, `/signup`, `/`, `/orders`, `/orders/:id`, `/profile`, `/connect`, `/genie`, and `/group/:code`.
    - Fixed metallic-blur top navbar (`Layout.tsx`), fixed-height scrollable Wallet box (`ProfilePage`), sticky Genie chat + Live Cart panel (`GeniePage`), and instant optimistic MCP token revoke (`ConnectPage`).
    - Added Genie SVG favicon and smooth `#tg-preloader` in `index.html` + `App.tsx`.
    - Updated `OrderDetailPage` layout (Group Order banner moved to left column under timeline, tightened map spacing, cleaned action buttons, removed `(no login needed)` label) and wired `<OrderTrackingMap>` into `GroupOrderPage.tsx` with `order.restaurant.lat/lng` + `order.delivery_coords` added to `packages/core/src/groupCart.ts` (`getGroupCartByCode`) so `/group/:code` renders the same OSRM road route and distance as `/orders/:id`.
  - **Latest Verification:** `pnpm --filter @twiggy/core typecheck && pnpm --filter @twiggy/core build && pnpm --filter @twiggy/server typecheck && pnpm --filter @twiggy/server build` and `pnpm --filter @twiggy/web typecheck && pnpm --filter @twiggy/web build` passed (`exit code 0`); `GET /api/group-carts/a6e8272492` verified returning `restaurant.lat/lng` and `delivery_coords`; earlier full suite `pnpm test` passed 13 test files (67 tests) against Neon Postgres before the UI/group-map edits.

---

## 6. Remaining Manual Submission Items (`docs/SUBMISSION.md`)
- Rotate exposed Neon/Gemini/Groq credentials before final public evaluation if needed.
- ~~Start uptime pinger on `https://twiggy-genie-re6k.onrender.com/healthz` (every 10 min).~~ (Configured via `cron-job.org`.)
- Record 3-minute demo video (`docs/WALKTHROUGH.md`).
