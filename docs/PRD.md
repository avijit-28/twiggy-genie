# Product requirements

## Problem
Users want to order food by describing what they want, in any AI assistant or in Twiggy's chat. The result must be correct and safe every time: right diet, no allergens, within budget, nothing ordered without consent.

## Users
- **Hungry user** in one of 6 cities, types or speaks a request.
- **External assistant** (Claude, ChatGPT, Gemini) acting for that user over MCP.
- **Evaluator** running hidden tests against `/mcp`.

## Success targets
| Measure | Target |
|---|---|
| Constraint violations in evals | 0 |
| Orders placed without a valid confirmation | 0 |
| Task success on 25+ intents | ≥ 85% (report the real figure) |
| First token in chat | < 3 s on a warm server |

## Requirements
| ID | Requirement | Accepted when |
|---|---|---|
| M1 | Sign up, log in, profile (address, diet, allergens, budget) | User A gets 404 on user B's cart and orders |
| M2 | Search, menus, carts, lifecycle | All five filters tested; closed restaurant rejects add, preview and place |
| M3 | 8 MCP tools with input and output schemas, bearer auth | Full order works in MCP Inspector and one other client |
| M4 | Genie agent | "make it two" and "swap the paneer" work; one question when ambiguous; waits for "yes" |
| M5 | Guardrails in code | Each rule has a test that calls the tool directly, without any LLM |
| M6 | Eval script | `pnpm eval` runs ≥ 25 intents and prints success, violations, tool calls, latency, cost |

### Good to have, in order
1. **G1** Streaming with tool trace (comes almost free with the AI SDK).
2. **G3** Live tracking over SSE.
3. **G2** "Your usual from X": most frequent past items per restaurant, re-checked by guardrails.

### Bonus (worth +30, so do it)
1. **Voice** in and out with the browser Web Speech API. Voice never bypasses the "yes" gate.
2. **Hinglish** through prompt examples plus an allergen and diet synonym list (`moongphali`, `doodh`, `jain khana`).

Not building: payments, real delivery partners, group orders, weather suggestions, OAuth, native mobile.

## Scoring map
| Area | Points | Where it is earned |
|---|---|---|
| Auth and data model | 10 | Day 1 |
| Commerce API | 15 | Day 1 |
| MCP server | 20 | Day 2 |
| Agent quality | 20 | Day 3 |
| Guardrails | 15 | Day 2 |
| Evals | 10 | Day 4 |
| Engineering | 10 | Every day |
| Bonus | +30 | Day 3 evening |

## User stories
- "Order something spicy under ₹300 in 30 minutes, no peanuts, I'm vegetarian."
- "Make it two." / "Swap the paneer for something less spicy."
- "Cancel that."  / "Where is my order?"
- "Get me my usual."
- "Kuch teekha mangwao, 250 ke andar."
