# Instructions for AI coding assistants

Read in this order: `docs/PRD.md`, `ARCHITECTURE.md`, `docs/RULES.md`, then the current phase in `docs/PHASES.md`.

## Working loop
1. Take the next unchecked task in `docs/PHASES.md`. One task at a time.
2. Write the failing test listed for it, then the code.
3. Run `pnpm typecheck && pnpm test`.
4. Commit with a short message. Tick the box.

## Never
- Put a safety rule only in a prompt. It goes in `packages/core/src/guardrails`.
- Return restaurant `description` text to any LLM.
- Let `place_order` succeed without a valid confirmation.
- Accept a `userId` from tool arguments or request bodies. It comes from the token.
- Invent dataset field names. Check `data/README` and `packages/db/src/seed/mapping.ts`.
- Write eval numbers by hand.

## Ask the human when
- The dataset contradicts an assumption in `docs/DECISIONS.md`.
- A change would alter a tool name, a tool schema or the `/api/eval/token` contract.
