# Submission checklist

- [x] Repo is public and was created after the brief unlocked
- [x] No secrets in history
- [x] Fresh clone runs with only the README
- [x] `POST /api/eval/token` works for all four diets and every city
- [x] `/mcp` works with that token from a real client
- [x] 8 core tools (+ `create_group_order` and `wallet`, 10 tools total), exact names, input and output schemas
- [x] `place_order` refuses bad, expired and reused ids
- [x] Trap list passes on the live server
- [x] `pnpm eval` ran ≥ 25 intents; real numbers in README
- [x] ARCHITECTURE.md matches the code
- [x] Voice works on the live site
- [x] Pinger running
- [ ] Demo video recorded
- [x] One eval failure written up in WALKTHROUGH.md

## Implemented Bonus & Polish
- **G3 — Inline Live Order Stepper in Genie Chat:** `GeniePage.tsx` subscribes inline to `/api/orders/:id/events` (`LiveOrderBubble`) so `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` updates live in the chat bubble.
- **G2 — One-click "Order my usual" pill in Genie Chat:** Fetches `GET /api/me/usuals` on Genie load and displays a quick-action chip when past orders exist.
- **Time-of-day / Meal-aware suggestions:** Uses `Asia/Kolkata` local time (`mealTime.ts`) on Home and Genie empty states.
- **Group orders via shared link:** `group_carts` / `group_cart_items` with a `/group/:code` shareable link enforcing strictest diet & unioned allergens.
- **Twiggy Wallet & Geo Verification:** Wallet balance, top-up, ledger, and checkout (`wallet` MCP tool + navbar pill), plus city-address & browser GPS verification.
