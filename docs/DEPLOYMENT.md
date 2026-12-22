# Deployment

## Services
- **Neon** Postgres, free plan. Use the pooled connection string.
- **Render** web service. Build `pnpm install && pnpm build`, start `pnpm start`, health `/healthz`.

A free Render service sleeps after 15 minutes without traffic and takes about a minute to wake, which could fail a hidden test. Ping `/healthz` every 10 minutes (cron-job.org or UptimeRobot) until results are out, or pay for one month. The free 750 instance hours cover one service all month.

## Steps
1. Create the Neon database, run `pnpm db:migrate && pnpm db:seed`.
2. Create the Render service from the GitHub repo, set env vars from `.env.example`.
3. Verify: `/healthz`, signup, eval token, Inspector against `/mcp`, one chat order.
4. Turn on the pinger.

## Check before Day 3
Open your LLM provider's rate-limit page. Free limits differ by model and account. If they are too low for 25 intents plus testing, add a second provider key or enable billing with a small cap.

## Rollback
Redeploy the previous commit in Render. Migrations only add; they never drop.
