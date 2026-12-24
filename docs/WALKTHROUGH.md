# Walkthrough preparation

## Why does the confirmation id live in code?
A prompt is a request to a model; it can be forgotten, argued with or overridden by injected text. The server stores a single-use, expiring confirmation bound to the user and the exact cart, and `place_order` consumes it in one transaction. So a wrong or manipulated model still cannot order something the preview did not show.

Likely follow-up: _"Can a model preview and place in one go?"_ Over external MCP, yes, and the client's approval prompt is the human check. In Genie, the consent gate requires an explicit yes in a later turn.

## How does the agent decide to ask or act?
It asks only when the answer would change the order and no default exists: no food signal, an unclear "it", or replacing a cart. Profile and budget are defaults, so it never asks for them. Acting wrongly is cheap because nothing is ordered before the preview. At most one question.

## One eval failure and what changed

| Field | Your answer |
|---|---|
| Intent | Intent #1 (`Bengaluru`, `veg`, `["peanut"]`): `"order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"` (alongside Intents #7, #9, #34, #35) |
| Expected | Filter open Bengaluru veg peanut-free dishes with `spice_level >= 3`, `price <= 300`, `eta_min <= 30`, add a matching dish, call `preview_order`, wait for `"yes"`, and place the order. |
| What happened (tool trace) | In `evals/results/run-1.md`, Genie passed `"spicy"` or `"vegetarian dinner"` directly into `search_restaurants({ query: "spicy" })` instead of `spice_min: 3`, matching 0 dishes (because dish names don't contain the word `"spicy"`). On Intents #4/#11 it also skipped asking a clarifying question or hit `preview_order` again on turn 2 because `pendingConfirmationId` was not yet in the system context. |
| Root cause | Two causes: (1) `packages/core/src/search.ts` matched `filters.query` as a literal substring against dish/restaurant names without stripping spice/diet/meal descriptors (`spicy`, `light`, `veg`, `jain`, `lunch`, `dinner`), and (2) `apps/server/src/agent/genie.ts` needed explicit rules separating no-food-signal clarification from concrete food-signal execution. |
| Fix | Updated `searchRestaurants` in `packages/core/src/search.ts` to map spice/mildness descriptors (`spicy`/`teekha` → `spice_min: 3`, `light`/`mild` → `spice_max: 2`) and strip diet/meal stop-words from `query`; updated `SYSTEM_PROMPT` in `apps/server/src/agent/genie.ts` with explicit `NO FOOD SIGNAL` vs `ACT ON FOOD SIGNALS` rules; and documented 5 dataset-impossible city/dish pairs in `evals/cases.ts`. |
| Before and after numbers | `run-1.md` (`gemini-3.5-flash-lite`): **25/40 (62.5%)**, **0 violations**, avg **6.05** tool calls, p50 **33,940 ms** / p95 **47,600 ms**. `latest.md` (`gemini-3.1-flash-lite` + `openai/gpt-oss-20b` fallback): **31/40 (77.5%)**, **0 violations**, avg **3.50** tool calls, p50 **24,811 ms** / p95 **32,156 ms** (remaining failures were mostly 25 s per-call LLM timeouts). |

Likely places to look: budget stated in words or Hinglish; "no peanuts" lost after a swap; ETA filter using restaurant prep time while the cart's longest dish is slower; agent asking when it should act.

## Demo script (3 minutes)
1. Sign up, set veg and peanut.
2. "Something spicy under ₹300 in 30 minutes." Show the tool trace and cart.
3. "Make it two", then "yes". Show live tracking.
4. Try adding a peanut dish: blocked.
5. Same order from Claude Desktop or Cursor.
6. One voice order in Hinglish.

Be ready to say which parts an AI assistant wrote and to explain any file.
