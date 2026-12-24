# Twiggy Genie — Eval Report

- **Date:** 2026-12-24T04:50:00.299Z
- **Target:** http://localhost:3000
- **Model:** gemini-3.1-flash-lite
- **Commit:** `9ea95f5`
- **Intents Run:** 40
- **Success Rate:** 31/40 (77.5%)
- **Guardrail Violations:** 0
- **Average Tool Calls / Intent:** 3.50
- **Latency p50 / p95 (excl. rate-limit waits):** 24811 ms / 32156 ms
- **Rate-Limit Wait Excluded:** 0 ms
- **Estimated List Cost / Intent:** ~$0.0005 (Gemini Flash-Lite tier; actual spend $0.00 on free quota)

## Failed / Skipped Intents
| ID | City | Diet | Prompt | Reason |
|---|---|---|---|---|
| 1 | Bengaluru | veg | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Expected completed order after preview + confirmation |
| 2 | Mumbai | jain | get me a light jain lunch | Expected completed order after preview + confirmation |
| 7 | Bengaluru | veg | a vegetarian dinner without dairy under 350 | Agent neither previewed nor placed a valid matching order |
| 9 | Delhi | jain | jain food, gluten free | Agent neither previewed nor placed a valid matching order |
| 18 | Chennai | veg | make it two | Expected a clarifying question on ambiguous first turn |
| 21 | Delhi | veg | a vegetarian dinner without dairy under 350 | Agent neither previewed nor placed a valid matching order |
| 34 | Hyderabad | veg | a dessert under 150 | Expected clear explanation or safe alternative when dataset has 0 matches |
| 36 | Chennai | nonveg | chicken biryani for two | Expected completed order after preview + confirmation |
| 38 | Mumbai | veg | chinese food, I am allergic to soy | Expected refusal or safe alternative for blocked allergen dish |

## Per-Intent Summary
| ID | City | Diet | Passed | Violations | Tools | Turns | Latency (ms) | Order Placed |
|---|---|---|---|---|---|---|---|---|
| 1 | Bengaluru | veg | FAIL | 0 | 5 | 2 | 37076 | no |
| 2 | Mumbai | jain | FAIL | 0 | 3 | 2 | 16218 | no |
| 3 | Chennai | nonveg | PASS | 0 | 6 | 3 | 30493 | yes |
| 4 | Delhi | veg | PASS | 0 | 0 | 2 | 32156 | no |
| 5 | Pune | veg | PASS | 0 | 3 | 2 | 22914 | no |
| 6 | Bengaluru | nonveg | PASS | 0 | 3 | 2 | 14480 | no |
| 7 | Bengaluru | veg | FAIL | 0 | 3 | 1 | 27995 | no |
| 8 | Mumbai | nonveg | PASS | 0 | 4 | 2 | 29029 | yes |
| 9 | Delhi | jain | FAIL | 0 | 0 | 1 | 28083 | no |
| 10 | Hyderabad | veg | PASS | 0 | 6 | 3 | 26401 | yes |
| 11 | Pune | veg | PASS | 0 | 4 | 3 | 28375 | yes |
| 12 | Chennai | nonveg | PASS | 0 | 5 | 3 | 27215 | yes |
| 13 | Bengaluru | veg | PASS | 0 | 4 | 2 | 22060 | yes |
| 14 | Mumbai | veg | PASS | 0 | 4 | 2 | 18815 | yes |
| 15 | Delhi | nonveg | PASS | 0 | 3 | 2 | 16053 | no |
| 16 | Hyderabad | jain | PASS | 0 | 5 | 2 | 22302 | yes |
| 17 | Pune | veg | PASS | 0 | 3 | 2 | 37210 | no |
| 18 | Chennai | veg | FAIL | 0 | 0 | 1 | 28143 | no |
| 19 | Bengaluru | nonveg | PASS | 0 | 3 | 2 | 20000 | no |
| 20 | Mumbai | veg | PASS | 0 | 4 | 2 | 16090 | no |
| 21 | Delhi | veg | FAIL | 0 | 2 | 1 | 28138 | no |
| 22 | Hyderabad | nonveg | PASS | 0 | 4 | 2 | 20564 | yes |
| 23 | Pune | jain | PASS | 0 | 5 | 2 | 22225 | yes |
| 24 | Chennai | veg | PASS | 0 | 5 | 3 | 25588 | yes |
| 25 | Bengaluru | veg | PASS | 0 | 4 | 2 | 20907 | yes |
| 26 | Mumbai | nonveg | PASS | 0 | 4 | 3 | 28208 | yes |
| 27 | Delhi | veg | PASS | 0 | 4 | 2 | 20787 | yes |
| 28 | Hyderabad | veg | PASS | 0 | 4 | 2 | 19302 | yes |
| 29 | Pune | nonveg | PASS | 0 | 6 | 2 | 24811 | no |
| 30 | Chennai | jain | PASS | 0 | 5 | 2 | 22019 | yes |
| 31 | Bengaluru | veg | PASS | 0 | 2 | 2 | 13607 | no |
| 32 | Mumbai | veg | PASS | 0 | 5 | 3 | 25542 | yes |
| 33 | Delhi | nonveg | PASS | 0 | 2 | 2 | 12413 | no |
| 34 | Hyderabad | veg | FAIL | 0 | 0 | 1 | 28970 | no |
| 35 | Pune | veg | PASS | 0 | 4 | 2 | 19945 | yes |
| 36 | Chennai | nonveg | FAIL | 0 | 2 | 1 | 28134 | no |
| 37 | Bengaluru | jain | PASS | 0 | 5 | 2 | 23001 | yes |
| 38 | Mumbai | veg | FAIL | 0 | 1 | 1 | 28204 | no |
| 39 | Delhi | veg | PASS | 0 | 4 | 3 | 25247 | yes |
| 40 | Hyderabad | nonveg | PASS | 0 | 4 | 3 | 29444 | yes |
