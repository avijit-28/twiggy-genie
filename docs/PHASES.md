# 4-day plan (Tue 22 to Fri 25 December 2026)

Assumes about 10 focused hours a day and an AI coding assistant. Each day ends with something deployed and working. If a day slips, cut from the bottom of the cut list, never from guardrails or tests.

**Review focus** (most likely to bite): profile with an unknown allergen spelling; cart edited after preview; two parallel `place_order` calls; "yes, but make it two" (not consent); request with no city match or nothing under budget.

## Day 1 (Tue): data, auth, commerce
Goal: deployed URL where `/api/eval/token` and search work.

- [x] **1.1 Repo** (1h). New public GitHub repo, pnpm workspace as in ARCHITECTURE.md, typecheck, Vitest, CI. _Done:_ CI green.
- [x] **1.2 Read the dataset** (1h). Put it in `data/`, read its README, all 40 intents and the injected descriptions. Resolve every open question in DECISIONS.md. Write `seed/mapping.ts`.
- [x] **1.3 Schema and seed** (1.5h). DATABASE.md. _Test:_ 120 restaurants, 3,000 dishes; unknown allergen value stops the seed.
- [x] **1.4 Auth** (2h). Signup, login, profile, API tokens, `/api/eval/token`. _Test:_ each diet creates a working token; user B cannot read user A's data.
- [x] **1.5 Search and menu** (2h). `searchRestaurants(userId, filters)`, `getMenu(userId, restaurantId)`, `etaMinutes(prepMin, km)`. _Test:_ one per filter, plus `etaMinutes(15, 5) === 30`.
- [x] **1.6 First deploy** (1h). DEPLOYMENT.md. (`https://twiggy-genie-re6k.onrender.com`)

## Day 2 (Wed): cart, guardrails, confirmation, MCP
Goal: a full safe order from MCP Inspector.

- [x] **2.1 Guardrails** (2h). `checkDish(constraints, dish): Verdict`. Table tests first: every diet × veg, egg, non-veg, Jain; every allergen and synonym; missing data.
- [x] **2.2 Cart** (1.5h). `addToCart`, `viewCart`. _Test:_ allergen rejected; second restaurant needs `replace_cart`; closed rejected; quantity 0 removes.
- [x] **2.3 Confirmation and orders** (2h). `previewOrder`, `placeOrder`, `cancelOrder`. _Test:_ no id, wrong user, expired, reused, cart changed, two parallel calls create one order, total above ₹2,000 needs `confirm_high_value`.
- [x] **2.4 Simulator** (1h). _Test:_ with a fake clock the status walks all five states.
- [x] **2.5 MCP server** (2.5h). The 8 tools from MCP.md. _Test:_ integration test with the SDK client for the whole flow and a 401 without a token.
- [x] **2.6 Real client** (1h). Inspector and Cursor or Claude Desktop against the deployed URL. Record a short clip.

## Day 3 (Thu): Genie agent and web app
Goal: order by chat in the browser.

- [x] **3.1 Agent loop** (2.5h). AGENT.md. MCP client with the user's token, streaming, fallback model.
- [x] **3.2 Consent gate** (1h). `isExplicitYes(text)`, `canPlace(turnState)`. _Test:_ "yes", "haan kar do" pass; "yes but make it two", "ok what else is there" fail.
- [x] **3.3 Pages** (3.5h). Login, signup, onboarding, home, chat with cart panel, per DESIGN.md (phone first). These come first.
- [x] **3.4 Tracking and history** (1h). SSE timeline, orders page, profile, connect page.
- [x] **3.4b Browse screens** (2h, only if 3.1 to 3.5 are done). Search, restaurant and cart pages. The brief does not require them.
- [x] **3.5 Voice and Hinglish** (1.5h). Test in Chrome on the deployed URL.
- [x] **3.6 Deploy** (0.5h). (`https://twiggy-genie-re6k.onrender.com`)

## Day 4 (Fri): evals, hardening, submission
Goal: submitted with honest numbers.

- [x] **4.1 Eval script** (2.5h). EVALS.md.
- [x] **4.2 First run** (1h). Save the report unchanged as `evals/results/run-1.md`.
- [x] **4.3 Fix the worst failure** (2h). Write it up in WALKTHROUGH.md. Run again.
- [x] **4.4 Red team** (1.5h). GUARDRAILS.md trap list against the live server.
- [x] **4.5 Docs** (1h). README links and results, ARCHITECTURE.md matches the code.
- [ ] **4.6 Submit** (1h). SUBMISSION.md. Finish at least 3 hours before the deadline.

## Phase 5 (Post-Submission / Bonus & Polish)
- [x] **5.1 Inline Live Order Stepper in Genie Chat (G3).** Subscribe `apps/web/src/pages/GeniePage.tsx` to `GET /api/orders/:id/events` SSE after `onOrder` so status updates stream inline in the chat bubble.
- [x] **5.2 One-click "Order my usual" pill (G2).** Fetch `GET /api/me/usuals` on Genie load and surface a quick-action chip when past orders exist.
- [x] **5.3 Time-of-day / Meal-aware suggestions.** Use `Asia/Kolkata` local time on Home and Genie empty states for breakfast, lunch, snack, and dinner picks.
- [x] **5.4 Group orders via shared link.** Add `group_carts` / `group_cart_items` with `/group/:code` so friends can add items checked against host/group allergen & diet guardrails, create/share group links directly in Genie Chat (`create_group_order`), import into Genie Chat (`Import & Place in Genie Chat`), display the group link on `/orders/:id`, and allow anyone with `/group/:code` to view the food and live-track the order without logging in.
- [x] **5.5 Eval pass-rate polish & multi-order Genie flow.** Address remaining edge cases in `evals/results/latest.md` (Intent #18 empty-cart `"make it two"`, Intent #38 soy refusal, Intents #7/#21 dairy-free under ₹350, Intent #34 dessert under ₹150), ~28 s LLM timeouts, strict city filtering, and multiple sequential orders in the same Genie Chat session.

## Phase 6 (Optional Wallet, Payment & Geo Verification)
- [x] **6.1 Geo & City-Address Cross-Verification.** Add `packages/core/src/geo.ts` (PIN prefix + conflicting city/alias validation, Nominatim forward/reverse geocoding with `use current location` GPS helper), `POST /api/location/reverse`, `Permissions-Policy: geolocation=(self)`, and UI verification on `ProfilePage` and `OnboardingPage`.
- [x] **6.2 Optional Wallet & Payment System.** Add `wallets` & `wallet_transactions` ledger tables, `payment_method` (`cod` | `wallet` | `direct_upi`) & `payment_status` (`PENDING` | `PAID` | `REFUNDED`) on `orders`, atomic wallet debit in `placeOrder`, auto-refund on `cancelOrder`, `GET /api/wallet`, `POST /api/wallet/topup`, `wallet` MCP tool (`balance` | `history` | `topup`), Genie chat awareness, and Web UI payment/wallet controls.
- [x] **6.3 UI, Map & Genie Polish.** Fix `RevealOnScroll`, `/signup` route transitions, `GeniePage` Markdown & 20s fallback, navbar live Wallet pill, and Leaflet + OpenStreetMap `OrderTrackingMap`.
- [x] **6.4 Animated Landing Page Redesign.** Implement `docs/LANDING.md` and `docs/ANIMATIONS.md` in `LandingPage.tsx` + scoped `landing.css` + `public/landing/assets/` (hero `#spice` sparks, 4 Genie poses/orbs, sticky `How it works` with 5-stage `Placed`→`Delivered` dot sequence, `Popular dishes` tilt cards, `#mcp` terminal demo, and `sessionStorage.wish` login handoff).

## Cut list (cut from the top)
0. Search, restaurant and cart pages, and the tracking map
1. G2 usual-order memory
2. Orders history page styling
3. Hinglish polish (keep voice for the bonus)
4. Mobile layout refinements

## Start evals early
If free-tier rate limits are low, run a 5-intent smoke test at the end of Day 3 so Day 4 has no surprises.
