# Testing

| Level | What | Tool |
|---|---|---|
| Unit | ETA, filters, diet matrix, allergen synonyms, consent parser | Vitest |
| Integration | cart, confirmation, orders against a real Postgres | Vitest + Neon branch |
| MCP | full flow and 401 through the SDK client | Vitest |
| Agent | consent gate with a fake model that tries to place early | Vitest |
| End to end | evals | `pnpm eval` |
| Manual | real MCP client, voice, phone width | checklist |

## Must-have tests
- `place_order` without id, with another user's id, expired, reused: all fail.
- Two parallel `place_order` calls with one id: exactly one order.
- Model calls `place_order` in the preview turn: blocked by the gate.
- Every row of the GUARDRAILS.md trap list.
- User isolation on every `/api/*` route and tool.
- Simulator reaches DELIVERED with a fake clock; cancel fails after PREPARING starts.

CI runs typecheck and tests on every push. Evals run by hand because they spend model quota.
