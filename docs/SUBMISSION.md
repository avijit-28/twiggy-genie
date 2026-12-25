# Submission checklist

- [x] Repo is public and was created after the brief unlocked
- [x] No secrets in history
- [x] Fresh clone runs with only the README
- [x] `POST /api/eval/token` works for all four diets and every city
- [x] `/mcp` works with that token from a real client
- [x] 8 core tools (+ `create_group_order` in Phase 5), exact names, input and output schemas
- [x] `place_order` refuses bad, expired and reused ids
- [x] Trap list passes on the live server
- [x] `pnpm eval` ran ≥ 25 intents; real numbers in README
- [x] ARCHITECTURE.md matches the code
- [x] Voice works on the live site
- [x] Pinger running
- [ ] Demo video recorded
- [x] One eval failure written up in WALKTHROUGH.md

## Phase 5 — Leftover Gaps & Bonus Polish
### Leftover / Partial Feature Gaps
- **G3 — Live order tracking pushed into chat:** `GET /api/orders/:id/events` SSE works on `/orders/:id`, whereas `apps/web/src/pages/GeniePage.tsx` currently renders a static post-order card with a `Track order →` link instead of subscribing to SSE inline.
- **Eval pass rate (`31/40`, `77.5%`, `0` guardrail violations):** Remaining 9 failures in `evals/results/latest.md` are driven by ~28 s per-call LLM timeouts and edge-case handling (Intent #18 `"make it two"` on empty cart, Intent #38 soy allergy refusal, Intents #7/#21 dairy-free under ₹350, Intent #34 dessert under ₹150).

## Bonus & Next-Step Ideas
- **Inline Live Order Stepper in Genie Chat (completes G3):** Subscribe `GeniePage.tsx` to `/api/orders/:id/events` after `onOrder` so `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` updates live in the chat bubble.
- **One-click "Order my usual" pill in Genie Chat (highlights G2):** Fetch `GET /api/me/usuals` on Genie load and show a quick-action chip when past orders exist.
- **Time-of-day / Meal-aware suggestions:** Use `Asia/Kolkata` local time on Home and Genie empty states to suggest breakfast, lunch, evening snacks, or dinner/late-night picks.
- **Group orders via shared link:** Add `group_carts` / `group_cart_items` with a `/group/:code` shareable link where friends add items checked against host/group allergen & diet guardrails before the host previews and places.
