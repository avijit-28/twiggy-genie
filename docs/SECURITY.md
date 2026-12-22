# Security

- Passwords: argon2id. Login errors do not reveal whether an email exists.
- Cookies: httpOnly, Secure, SameSite=Lax. Check `Origin` on state-changing requests.
- Tokens: 32 random bytes, only the SHA-256 stored, shown once, revocable, expiring.
- Every query filters by `user_id`. Another user's object is a 404.
- Rate limits: login 10/min/IP, chat 20/min/user, eval token 60/min/IP.
- Request body limit 32 kB; chat message 2,000 characters.
- Logs never contain tokens, passwords or full addresses.
- Secrets only in host env vars. Public repo: run a secret scan before pushing.

## Threats
| Threat | Control |
|---|---|
| Injected restaurant text | Not returned to models; guardrails in tools |
| Stolen MCP token | Expiry, revoke, per-user scope, high-value check |
| Public eval endpoint abused | Rate limit, 7-day expiry, sandbox users with no real money |
| LLM quota drain | Per-user chat limit, max 8 steps |
| DNS rebinding | Origin and Host checks |

Allergen data comes from restaurants. The UI says so and tells users with severe allergies to confirm with the restaurant.
