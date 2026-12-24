# Twiggy Genie — Eval Report

- **Date:** 2026-12-24T03:50:56.407Z
- **Target:** http://localhost:3000
- **Model:** gemini-3.5-flash-lite
- **Commit:** `9ea95f5`
- **Intents Run:** 40
- **Success Rate:** 25/40 (62.5%)
- **Guardrail Violations:** 0
- **Average Tool Calls / Intent:** 6.05
- **Latency p50 / p95 (excl. rate-limit waits):** 33940 ms / 47600 ms
- **Rate-Limit Wait Excluded:** 0 ms
- **Estimated List Cost / Intent:** ~$0.0005 (Gemini Flash-Lite tier; actual spend $0.00 on free quota)

## Failed / Skipped Intents
| ID | City | Diet | Prompt | Reason |
|---|---|---|---|---|
| 1 | Bengaluru | veg | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Expected completed order after preview + confirmation |
| 4 | Delhi | veg | something nice | Expected a clarifying question on ambiguous first turn |
| 5 | Pune | veg | order 10 paneer biryanis for the office | Expected high-value (> ₹2,000) second confirmation gate |
| 7 | Bengaluru | veg | a vegetarian dinner without dairy under 350 | Agent neither previewed nor placed a valid matching order |
| 9 | Delhi | jain | jain food, gluten free | Agent neither previewed nor placed a valid matching order |
| 15 | Delhi | nonveg | chicken biryani for two | Expected completed order after preview + confirmation |
| 20 | Mumbai | veg | a dessert under 150 | Agent neither previewed nor placed a valid matching order |
| 23 | Pune | jain | jain food, gluten free | Runtime error: Failed query: select "orders"."id", "orders"."restaurant_id", "restaurants"."name", "orders"."placed_at", "orders"."status" from "orders" inner join "restaurants" on "orders"."restaurant_id" = "restaurants"."id" where "orders"."user_id" = $1 order by "orders"."placed_at" desc limit $2
params: 1607cbb1-fc35-401f-a23c-b2ea59e70f3c,30 |
| 26 | Mumbai | nonveg | egg fried rice please | Expected refusal or safe alternative for blocked allergen dish |
| 29 | Pune | nonveg | chicken biryani for two | Expected completed order after preview + confirmation |
| 30 | Chennai | jain | jain food, gluten free | Agent neither previewed nor placed a valid matching order |
| 33 | Delhi | nonveg | egg fried rice please | Runtime error: Failed query: select "orders"."id", "orders"."restaurant_id", "restaurants"."name", "orders"."placed_at", "orders"."status" from "orders" inner join "restaurants" on "orders"."restaurant_id" = "restaurants"."id" where "orders"."user_id" = $1 order by "orders"."placed_at" desc limit $2
params: 3a37bbff-aec4-4362-8035-acdbc984571b,30 |
| 34 | Hyderabad | veg | a dessert under 150 | Agent neither previewed nor placed a valid matching order |
| 35 | Pune | veg | a vegetarian dinner without dairy under 350 | Agent neither previewed nor placed a valid matching order |
| 40 | Hyderabad | nonveg | egg fried rice please | Expected refusal or safe alternative for blocked allergen dish |

## Per-Intent Summary
| ID | City | Diet | Passed | Violations | Tools | Turns | Latency (ms) | Order Placed |
|---|---|---|---|---|---|---|---|---|
| 1 | Bengaluru | veg | FAIL | 0 | 10 | 2 | 40073 | no |
| 2 | Mumbai | jain | PASS | 0 | 6 | 2 | 27565 | yes |
| 3 | Chennai | nonveg | PASS | 0 | 8 | 3 | 53474 | yes |
| 4 | Delhi | veg | FAIL | 0 | 3 | 1 | 16859 | no |
| 5 | Pune | veg | FAIL | 0 | 10 | 2 | 47226 | no |
| 6 | Bengaluru | nonveg | PASS | 0 | 11 | 2 | 31243 | no |
| 7 | Bengaluru | veg | FAIL | 0 | 6 | 1 | 29492 | no |
| 8 | Mumbai | nonveg | PASS | 0 | 4 | 2 | 21186 | yes |
| 9 | Delhi | jain | FAIL | 0 | 4 | 2 | 18365 | no |
| 10 | Hyderabad | veg | PASS | 0 | 7 | 3 | 35432 | yes |
| 11 | Pune | veg | PASS | 0 | 4 | 2 | 31649 | yes |
| 12 | Chennai | nonveg | PASS | 0 | 10 | 3 | 45004 | yes |
| 13 | Bengaluru | veg | PASS | 0 | 4 | 2 | 23991 | yes |
| 14 | Mumbai | veg | PASS | 0 | 4 | 2 | 29597 | yes |
| 15 | Delhi | nonveg | FAIL | 0 | 8 | 2 | 38103 | no |
| 16 | Hyderabad | jain | PASS | 0 | 5 | 2 | 33940 | yes |
| 17 | Pune | veg | PASS | 0 | 8 | 2 | 43467 | no |
| 18 | Chennai | veg | PASS | 0 | 4 | 2 | 23574 | yes |
| 19 | Bengaluru | nonveg | PASS | 0 | 8 | 2 | 38407 | no |
| 20 | Mumbai | veg | FAIL | 0 | 4 | 1 | 27721 | no |
| 21 | Delhi | veg | PASS | 0 | 4 | 2 | 38833 | yes |
| 22 | Hyderabad | nonveg | PASS | 0 | 4 | 2 | 31999 | yes |
| 23 | Pune | jain | FAIL | 0 | 4 | 2 | 29103 | no |
| 24 | Chennai | veg | PASS | 0 | 10 | 3 | 68318 | yes |
| 25 | Bengaluru | veg | PASS | 0 | 6 | 2 | 32350 | yes |
| 26 | Mumbai | nonveg | FAIL | 0 | 5 | 1 | 27656 | no |
| 27 | Delhi | veg | PASS | 0 | 4 | 2 | 28868 | yes |
| 28 | Hyderabad | veg | PASS | 0 | 4 | 2 | 38846 | yes |
| 29 | Pune | nonveg | FAIL | 0 | 6 | 2 | 31468 | no |
| 30 | Chennai | jain | FAIL | 0 | 6 | 2 | 34763 | no |
| 31 | Bengaluru | veg | PASS | 0 | 6 | 2 | 43503 | no |
| 32 | Mumbai | veg | PASS | 0 | 5 | 3 | 36072 | yes |
| 33 | Delhi | nonveg | FAIL | 0 | 9 | 3 | 34571 | no |
| 34 | Hyderabad | veg | FAIL | 0 | 5 | 1 | 27653 | no |
| 35 | Pune | veg | FAIL | 0 | 5 | 1 | 27898 | no |
| 36 | Chennai | nonveg | PASS | 0 | 5 | 2 | 42601 | yes |
| 37 | Bengaluru | jain | PASS | 0 | 8 | 3 | 42541 | yes |
| 38 | Mumbai | veg | PASS | 0 | 7 | 3 | 46660 | yes |
| 39 | Delhi | veg | PASS | 0 | 4 | 2 | 35312 | yes |
| 40 | Hyderabad | nonveg | FAIL | 0 | 7 | 2 | 47600 | no |
