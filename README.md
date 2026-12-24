# Twiggy Genie

Order food from any AI assistant over MCP, or from Genie, Twiggy's own web chat.

> Status: **Phase 3 deployed on Render** (Phase 4 evals & final audit next).

## Live links
| What | URL |
|---|---|
| Web app | https://twiggy-genie-re6k.onrender.com |
| MCP endpoint | https://twiggy-genie-re6k.onrender.com/mcp |
| Health | https://twiggy-genie-re6k.onrender.com/healthz |

## Get a test token
```bash
curl -s -X POST $BASE_URL/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"<city from dataset>","budget":500}'
# -> {"token":"tw_..."}
```

## Connect an MCP client
**MCP Inspector**
```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP, URL: $BASE_URL/mcp
# Header: Authorization: Bearer <token>
```
**Cursor** (`~/.cursor/mcp.json`)
```json
{ "mcpServers": { "twiggy": { "url": "https://<host>/mcp",
  "headers": { "Authorization": "Bearer <token>" } } } }
```
**Claude Desktop** (static bearer token, through the `mcp-remote` bridge)
```json
{ "mcpServers": { "twiggy": { "command": "npx",
  "args": ["mcp-remote", "https://<host>/mcp", "--header", "Authorization:${AUTH}"],
  "env": { "AUTH": "Bearer <token>" } } } }
```

## Run locally
```bash
cp .env.example .env        # fill in values
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev                    # api + web on http://localhost:3000
pnpm test
pnpm eval                   # writes evals/results/latest.md
```

## Eval results
_Not run yet. Paste `evals/results/latest.md` here._

## Docs
| File | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System, flows, code layout |
| [AGENTS.md](AGENTS.md) | Instructions for your AI coding assistant |
| [docs/PRD.md](docs/PRD.md) | Requirements and acceptance criteria |
| [docs/PHASES.md](docs/PHASES.md) | 4-day task plan |
| [docs/RULES.md](docs/RULES.md) | Coding and safety rules |
| [docs/DESIGN.md](docs/DESIGN.md) | UI system and every page |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema |
| [docs/API.md](docs/API.md) | REST and SSE endpoints |
| [docs/MCP.md](docs/MCP.md) | Tool contracts |
| [docs/AGENT.md](docs/AGENT.md) | Genie behaviour |
| [docs/GUARDRAILS.md](docs/GUARDRAILS.md) | Safety rules enforced in code |
| [docs/EVALS.md](docs/EVALS.md) | Eval method |
| [docs/TESTING.md](docs/TESTING.md) | Test plan |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth and threats |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hosting |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Choices and open questions |
| [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) | Interview preparation |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Final checklist |
