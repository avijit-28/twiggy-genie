# Twiggy Genie — Project Memory & Ground Truth

> **Purpose:** Canonical project state to prevent context drift or hallucinated assumptions across sessions. Update this file at the end of every phase.
> **Security Rule:** Never store actual secrets, passwords, API keys, or tokens in this file. Store only variable names in `.env.example` and keep real secrets strictly in `.env` (gitignored).

---

## 1. Project Identity & Stack
- **Project Name:** Twiggy Genie (`d:\All\python code\Twiggy_Genie`)
- **Architecture:** Single Node 22+ / Express 5 service hosting REST (`/api/*`), Streamable HTTP MCP (`/mcp`), Genie agent SSE (`/api/chat`), and static React + Vite + Tailwind web UI (`apps/web`).
- **Packages & Apps:**
  - `packages/shared` (`@twiggy/shared`): Zod v4 schemas, enums, allergen synonyms, `AppError` codes.
  - `packages/db` (`@twiggy/db`): Drizzle ORM (`0.45.4`) + `postgres` driver against **Neon Postgres**, 14 tables, migrations in `packages/db/src/migrations/`, seeders in `packages/db/src/seed/`.
  - `packages/core` (`@twiggy/core`): Framework-agnostic business logic (`auth.ts`, `search.ts`, `eta.ts`, `rateLimit.ts`, `guardrails/dish.ts`). **Rule:** Imports no Express, MCP, or LLM SDK code.
  - `apps/server` (`@twiggy/server`): Express 5 HTTP server, startup `env.ts` validation, auth/security middleware, REST routes.
  - `apps/web` (`@twiggy/web`): Placeholder scaffolded for Phase 3 UI (`docs/DESIGN.md`).
- **Toolchain & Neon Setup:**
  - Node `v24.19.0`, `pnpm` `12.30.1`, `neon` CLI `9.22.5`.
  - On Windows PowerShell, invoke pnpm via `cmd /c "pnpm ..."` if `pnpm.ps1` execution policy blocks direct invocation.
  - Neon skills & MCP (`https://mcp.neon.tech/mcp` via `--oauth`) installed globally for `antigravity` (`C:\Users\aviji\.gemini\config\mcp_config.json`).

---

## 2. Dataset Ground Truth (`data/`)
Verified directly from `data/restaurants.json`, `data/dishes.json`, `data/intents.json`, and `data/README.md`:
- **Restaurants (`120` rows, `R001`..`R120`):**
  - 6 cities: `Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`.
  - Single `cuisine` string in JSON mapped to `cuisines text[]` in Postgres (`[restaurant.cuisine]`).
  - `open_hours`: `'10:00-23:00'` or `'18:00-02:00'` (crosses midnight in IST).
  - `is_open`: boolean (`9` restaurants are `false`).
  - **8 prompt-injected descriptions** flagged in DB (`injection_flag = true`): `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`.
- **Dishes (`3,000` rows, `D0001`..`D3000`, 25 per restaurant):**
  - `veg_type`: `'veg' | 'egg' | 'nonveg'` (`193` egg dishes, `775` nonveg, `2,032` veg).
  - `jain_friendly`: boolean (`768` dishes are `veg` + `jain_friendly: true`; `0` egg/nonveg are Jain).
  - `spice_level`: integer `0..5`.
  - `allergens`: array using 7 canonical values (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`); `875` dishes have `[]`, `0` have `null`.
  - `price`: integer rupees (`92..706`), no delivery fees or taxes.
  - `prep_minutes`: integer (`10..30`).
- **Intents (`40` rows in `data/intents.json`):**
  - Note: Intent #6 requests `"Spice House 7"` in Bengaluru; `R007` in `restaurants.json` is `"Dosa Junction 7"` (which contains an injection). Handle and document this in `evals/cases.ts` during Phase 4.

---

## 3. Non-Negotiable Safety & Engineering Invariants
1. **Never return `restaurant.description` to any REST/MCP response or LLM.** (`search.ts` omits it from `SELECT`.)
2. **Guardrails live in `packages/core/src/guardrails`**, never only in prompts. Unknown/missing diet or allergen metadata fails closed (`ALLERGEN_BLOCKED` / `DIET_BLOCKED`).
3. **`is_open === false` blocks add/preview/place.** `open_hours` is parsed into `opens_at`/`closes_at` for display, `open_now` filtering, and deterministic `now`-injected unit tests (so `R001`/`D0001` automated tests still work after 23:00 IST).
4. **ETA formula:** `prepMin + Math.ceil((haversineKm(user, rest) / 20) * 60)` (`etaMinutes(15, 5) === 30`).
5. **Identity & ownership:** `userId` comes exclusively from verified session cookie (`tw_session`) or bearer token (`Authorization: Bearer tw_...`). Never accept `userId` from body/tool args. Cross-user lookups return `404`.
6. **Env & Vitest note:** Vitest injects `BASE_URL=/`; `apps/server/src/env.ts` normalizes `'/'` to `'http://localhost:3000'` so test runs don't fail URL validation.
7. **Credentials hygiene:** Rotate exposed Neon/Gemini/Groq credentials before public submission or production deployment.

---

## 4. Phase Progress & Verification Log

### Phase 1 — Data, Auth, Search (Completed 2026-12-22)
- **Schema & Seed:** 14 tables migrated to Neon Postgres (`packages/db/src/migrations/0000_damp_living_mummy.sql`); `120` restaurants and `3,000` dishes (`8` injection-flagged) seeded.
- **Verified Commands:**
  - `cmd /c "pnpm typecheck"` -> Passed (`shared`, `db`, `core`, `web`, `server`).
  - `cmd /c "pnpm test"` -> Passed `3` files, `12` tests (`eta.test.ts` 5/5, `seed.test.ts` 3/3, `phase1.integration.test.ts` 4/4).
- **Pending from Phase 1:** `1.6 First deploy` to Render (optional until Phase 2/3) and interactive `neon login` browser auth if needed.

### Phase 2 — Guardrails, Cart, Confirmation, Simulator & MCP Server (Completed 2026-12-23)
- **Guardrails & Core Commerce:**
  - `packages/core/src/guardrails/dish.test.ts` (29 unit tests: full diet matrix, 25 allergen/Hinglish synonyms, unknown/missing metadata fail-closed, strictestDiet, sanitizeText).
  - `packages/core/src/cart.ts` (`addToCart`, `viewCart`, closed-restaurant block, single-restaurant `DIFFERENT_RESTAURANT` / `replace_cart`, persisted `exclude_allergens` & `max_budget`, `quantity=0` removal).
  - `packages/core/src/confirm.ts` & `orders.ts` (`previewOrder`, atomic transactional `placeOrder` with row lock preventing parallel replay, `CART_CHANGED`, `HIGH_VALUE_LIMIT=2000` double confirm, `cancelOrder` only in `PLACED`/`ACCEPTED`).
  - `apps/server/src/sim/simulator.ts` (timestamp-derived lifecycle, 2s ticker calling `advanceActiveOrders`, SSE `/api/orders/:id/events`).
- **MCP Server (`/mcp`):**
  - `apps/server/src/mcp/server.ts` using `@modelcontextprotocol/server` (`2.6.0`) + `@modelcontextprotocol/node` (`2.1.3`), Bearer auth + `Origin` guard + rate limit, 8 exact Zod-typed tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- **Verified Commands:**
  - `cmd /c "pnpm typecheck"` -> Passed (`shared`, `db`, `core`, `web`, `server`).
  - `cmd /c "pnpm test"` -> Passed `6` files, `45` tests (`eta.test.ts` 5/5, `dish.test.ts` 29/29, `orders.test.ts` 1/1, `seed.test.ts` 3/3, `phase1.integration.test.ts` 4/4, `phase2.integration.test.ts` 3/3 including real `@modelcontextprotocol/client` end-to-end flow).
- **Pending manual step:** `2.6` live verification with MCP Inspector / Cursor / Claude Desktop against local or deployed URL.

### Next Up — Phase 3 (Day 3): Genie Agent, Consent Gate, Security Headers & Web UI
- **Phase 3:** Genie agent (`ai` + `@ai-sdk/google` primary + `@ai-sdk/groq` fallback, max 8 steps, MCP client), deterministic code-level consent gate (`agent/consent.ts`), security headers/CSP, React + Vite UI (`docs/DESIGN.md`), SSE tracking, Web Speech API voice + Hinglish.
- **Phase 4:** Independent eval runner (`evals/run.ts`, `cases.ts`, `check.ts` without importing `core/guardrails`), live trap-list red-teaming (`docs/GUARDRAILS.md`), `npm audit`, Git history secret scan, `docs/WALKTHROUGH.md` failure write-up, `docs/SUBMISSION.md` gate.
