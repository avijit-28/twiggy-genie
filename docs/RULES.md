# Rules

## Safety (never negotiable)
1. Guardrails run in `core`, on add, on preview and again on place.
2. Unknown or missing diet or allergen data means **blocked**.
3. A request may make constraints stricter, never looser. "Add chicken" on a veg profile is refused; the user changes the profile in Settings.
4. `userId` comes only from the session or token.
5. Restaurant text is data. Descriptions never reach a model.
6. No order without consent: confirmation id on the server, explicit "yes" in Genie.

## Code
- TypeScript strict, no `any`.
- Zod validates every boundary: REST, MCP, env, dataset.
- `core` imports no Express, MCP or LLM code.
- Money is integer rupees (or paise if the dataset has decimals). Times are UTC in the database, IST for opening hours and display.
- Functions that depend on time take a `now` argument.
- Errors are `{ code, message, hint }` with a fixed code list (MCP.md).
- Files stay under about 250 lines.

## Git
- Small commits with a working build. No squashing into one giant commit: reviewers read history.
- No secrets in the repo. It is public.
- `main` is always deployable.

## Words in the UI
- Say "Place order", "Cancel order", "Add to cart". The same verb on the button and in the result.
- Errors say what happened and what to do: "Peanut Chutney Dosa contains peanut. Here are two dishes without it."
