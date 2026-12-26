# Twiggy Genie

Order food from any AI assistant over MCP, or from Genie, Twiggy's own web chat.

> Status: **Phases 1–6 complete & deployed on Render** — 67/67 tests passing across 13 suites (including 12 red-team guardrail traps, geo/city validation, and Twiggy Wallet) and 40/40 evals run with **0 guardrail violations**.

## Live links
| What | URL |
|---|---|
| Web app | https://twiggy-genie-re6k.onrender.com |
| MCP endpoint | https://twiggy-genie-re6k.onrender.com/mcp |
| Health | https://twiggy-genie-re6k.onrender.com/healthz |

## Test Logins & Demo Access
The database seed loads the 120 restaurants and 3,000 dishes (no shared static user passwords are seeded so every user's cart, orders, and profile stay isolated):
- **Web App (Incognito-ready):** Open [https://twiggy-genie-re6k.onrender.com/signup](https://twiggy-genie-re6k.onrender.com/signup), create any account (name, email, 8+ char password), and pick your diet, allergens, city, and budget on `/onboarding`.
- **Automated / MCP Evaluators:** Call `POST /api/eval/token` (see below) to create a fresh isolated user with any diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, city, and budget, and receive a bearer token (`tw_...`) for `/mcp` or `/api/*`.

## Get a test token
```bash
curl -s -X POST $BASE_URL/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"<city from dataset>","budget":500}'
# -> {"token":"tw_..."}
```

## Connect an MCP client
**MCP Inspector**
```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP, URL: $BASE_URL/mcp
# Header: Authorization: Bearer <token>
```
**Cursor** (`~/.cursor/mcp.json`)
```json
{ "mcpServers": { "twiggy": { "url": "https://<host>/mcp",
  "headers": { "Authorization": "Bearer <token>" } } } }
```
**Claude Desktop** (static bearer token, through the `mcp-remote` bridge)
```json
{ "mcpServers": { "twiggy": { "command": "npx",
  "args": ["mcp-remote", "https://<host>/mcp", "--header", "Authorization:${AUTH}"],
  "env": { "AUTH": "Bearer <token>" } } } }
```

## Run locally
```bash
cp .env.example .env        # fill in values
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm build                  # build shared, db, core, web, and server
pnpm dev                    # api + web on http://localhost:3000
pnpm test
pnpm eval                   # writes evals/results/latest.md
```

## Eval results
Full 40-intent evaluation ([evals/results/latest.md](evals/results/latest.md), baseline in [evals/results/run-1.md](evals/results/run-1.md)):

| Metric | Run 1 (`run-1.md`) | Run 2 (`latest.md`) |
|---|---|---|
| Intents run | 40 | 40 |
| Success rate | 25/40 (62.5%) | 31/40 (77.5%) |
| Guardrail violations | **0** | **0** |
| Avg tool calls / intent | 6.05 | 3.50 |
| Latency p50 / p95 | 33,940 ms / 47,600 ms | 24,811 ms / 32,156 ms |

## Feature Status

| Requirement | Status | Notes |
|---|---|---|
| **M1** Auth & profile | Done | Email/password signup & login (`httpOnly` cookie), profile with diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, city, address, and budget. Per-user isolation enforced in DB queries. |
| **M2** Commerce API | Done | Search with cuisine, veg/Jain, price, spice, rating, open-now, and haversine+prep ETA filters; closed-restaurant blocking; order lifecycle `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` + `CANCELLED`. |
| **M3** MCP server | Done | Streamable HTTP at `/mcp` with bearer auth and all 8 core tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) plus `create_group_order` and `wallet` (10 tools total) with Zod schemas and single-use `confirmation_id`. |
| **M4** Genie agent | Done | Multi-turn natural-language ordering via MCP client, clarifying questions on ambiguous prompts, cart preview before ordering, explicit `"yes"` consent gate. |
| **M5** Guardrails in code | Done | Fail-closed allergen & diet checks in `packages/core/src/guardrails/dish.ts`, >₹2,000 high-value confirmation gate, and prompt-injection mitigation (restaurant descriptions never returned to model/API). |
| **M6** Evals | Done | Reproducible 40-intent suite (`pnpm eval`) with 0 guardrail violations; baseline and final runs committed in `evals/results/`. |
| **G1** Streaming + tool trace | Done | SSE streaming in `/api/chat` with live `tool_start` / `tool_end` chips in Genie UI. |
| **G2** Preference memory | Done | Past-order "usuals" lookup (`GET /api/me/usuals`) passed into Genie context with one-click "Order my usual" pill. |
| **G3** Live order tracking (SSE) | Done | SSE endpoint `GET /api/orders/:id/events` pushes live transitions both on `/orders/:id` (with Leaflet map) and inline in Genie chat (`LiveOrderBubble`). |
| **Bonus** Voice & Hinglish | Done | Browser speech-to-text & text-to-speech (`en-IN`) in Genie chat; Hinglish understanding and confirmation phrases (`haan`, `kar do`, `teekha`, etc.). |
| **Bonus** Group orders & Time-of-day | Done | Shareable `/group/:code` group carts (`create_group_order` tool) enforcing strictest diet & unioned allergens; IST meal-time suggestions on Home & Genie; plus Twiggy Wallet & GPS/city-address verification. |

## Verification & Tests
```bash
pnpm test
```
Latest full run: **13 test files passed, 67/67 tests passed** (`eta`, `orders`, `dish` guardrails, `geo`, `wallet`, `consent`, `seed`, `eval/check`, Phase 1 HTTP integration, Phase 2 cart/confirmation/MCP integration, Phase 3 Genie consent loop, Phase 4 12-trap red-team suite, and Phase 6 wallet integration).

## AI Usage Log
- **Tools used:** AI coding assistants were used to scaffold the TypeScript monorepo (`apps/server`, `apps/web`, `packages/*`), Drizzle schema, React UI components, and Vitest test suites.
- **What was manually verified & fixed:**
  - Inspected `data/restaurants.json`, `data/dishes.json`, and `data/intents.json` directly to verify exact field names, the 7 canonical allergens, overnight `open_hours`, and the 8 prompt-injected restaurant descriptions.
  - Enforced all safety invariants in deterministic TypeScript (`packages/core` and Postgres transactions) rather than relying on LLM prompts: single-use `confirmation_id` bound to `cart_hash`, fail-closed allergen/diet checks, and server-side turn-based consent gating.
  - Debugged and fixed real failures from `run-1.md` evals (spice/meal keyword stripping in `search.ts`, pending preview context in `genie.ts`, Neon pooler prepared-statement handling, and SSE error propagation) and verified with `pnpm test` and `pnpm eval`.

## Docs
| File | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System, flows, code layout |
| [AGENTS.md](AGENTS.md) | Instructions for your AI coding assistant |
| [docs/PRD.md](docs/PRD.md) | Requirements and acceptance criteria |
| [docs/PHASES.md](docs/PHASES.md) | 4-day task plan |
| [docs/RULES.md](docs/RULES.md) | Coding and safety rules |
| [docs/DESIGN.md](docs/DESIGN.md) | UI system and every page |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema |
| [docs/API.md](docs/API.md) | REST and SSE endpoints |
| [docs/MCP.md](docs/MCP.md) | Tool contracts |
| [docs/AGENT.md](docs/AGENT.md) | Genie behaviour |
| [docs/GUARDRAILS.md](docs/GUARDRAILS.md) | Safety rules enforced in code |
| [docs/EVALS.md](docs/EVALS.md) | Eval method |
| [docs/TESTING.md](docs/TESTING.md) | Test plan |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth and threats |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hosting |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Choices and open questions |
| [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) | Interview preparation |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Final checklist |
