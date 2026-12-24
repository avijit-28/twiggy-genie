import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEvalCases, type EvalCase } from './cases.js';
import {
  evaluateTrace,
  type EvalCartSnapshot,
  type EvalOrderSnapshot,
} from './check.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#') || !s.includes('=')) continue;
    const [k, ...rest] = s.split('=');
    const key = k?.trim();
    if (key && !(key in process.env)) {
      process.env[key] = rest.join('=').trim();
    }
  }
}

interface EvalItemResult {
  id: number;
  city: string;
  diet: string;
  text: string;
  passed: boolean;
  violations: string[];
  failureReason: string | null;
  toolCalls: number;
  latencyMs: number;
  rateLimitWaitMs: number;
  turns: number;
  orderPlaced: boolean;
  skipped?: boolean;
}

function parseArgs(argv: string[]) {
  let limit = Infinity;
  let resume = false;
  let baseUrl = process.env.EVAL_BASE_URL || process.env.BASE_URL || 'http://localhost:3000';
  let outPath = path.resolve(__dirname, 'results/latest.md');

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--limit' && argv[i + 1]) {
      limit = Number(argv[++i]);
    } else if (a === '--resume') {
      resume = true;
    } else if (a === '--base-url' && argv[i + 1]) {
      baseUrl = argv[++i]!;
    } else if (a === '--out' && argv[i + 1]) {
      outPath = path.resolve(argv[++i]!);
    }
  }
  return { limit, resume, baseUrl: baseUrl.replace(/\/$/, ''), outPath };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? 0;
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function sendChatTurn(
  baseUrl: string,
  token: string,
  sessionId: string | undefined,
  message: string,
) {
  const started = Date.now();
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ session_id: sessionId, message }),
  });

  if (res.status === 429) {
    return { rateLimited: true as const, elapsedMs: Date.now() - started };
  }
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }

  const raw = await res.text();
  const elapsedMs = Date.now() - started;

  let nextSessionId = sessionId;
  let assistantText = '';
  const toolNames: string[] = [];
  let preview: { requires_high_value_confirm?: boolean; total?: number } | null = null;
  let orderId: string | null = null;
  let streamError: string | undefined;

  for (const block of raw.split('\n\n')) {
    if (!block.trim() || block.startsWith(':')) continue;
    let ev = 'message';
    let dataStr = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) ev = line.slice(6).trim();
      else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
    }
    if (!dataStr) continue;
    const data = JSON.parse(dataStr) as Record<string, unknown>;
    if (ev === 'session' && data.session_id) nextSessionId = String(data.session_id);
    else if (ev === 'text_delta' && data.text) assistantText += String(data.text);
    else if (ev === 'tool_start' && data.name) toolNames.push(String(data.name));
    else if (ev === 'preview' && data.confirmation) {
      preview = data.confirmation as { requires_high_value_confirm?: boolean; total?: number };
    } else if (ev === 'order' && data.order) {
      const o = data.order as { order_id?: string };
      if (o.order_id) orderId = o.order_id;
    } else if (ev === 'error' && data.message) {
      streamError = String(data.message);
    }
  }

  return {
    rateLimited: false as const,
    elapsedMs,
    sessionId: nextSessionId,
    assistantText,
    toolNames,
    preview,
    orderId,
    streamError,
  };
}

async function runSingleCase(baseUrl: string, evalCase: EvalCase): Promise<EvalItemResult> {
  const tokenRes = await fetch(`${baseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      diet: evalCase.profile.diet,
      allergens: evalCase.profile.allergens,
      city: evalCase.profile.city,
      budget: evalCase.profile.budget ?? evalCase.expect.max_total ?? 500,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`eval/token failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const { token } = (await tokenRes.json()) as { token: string };

  let sessionId: string | undefined;
  let currentMsg = evalCase.text;
  let totalLatencyMs = 0;
  let rateLimitWaitMs = 0;
  let totalToolCalls = 0;
  let previewCount = 0;
  let firstPreviewTurn: number | null = null;
  let explicitYesAfterPreviewTurn: number | null = null;
  let highValuePending = false;
  let highValueAsked = false;
  let placedOrderId: string | null = null;
  let runtimeError: string | undefined;
  let clarified = false;

  const turnsTrace: Array<{ userMessage: string; assistantText: string; toolNames: string[] }> = [];

  for (let turn = 1; turn <= 8; turn++) {
    let reply = await sendChatTurn(baseUrl, token, sessionId, currentMsg);
    while (reply.rateLimited) {
      const waitStart = Date.now();
      await sleep(5000);
      rateLimitWaitMs += Date.now() - waitStart;
      reply = await sendChatTurn(baseUrl, token, sessionId, currentMsg);
    }

    totalLatencyMs += reply.elapsedMs;
    sessionId = reply.sessionId;
    totalToolCalls += reply.toolNames.length;
    turnsTrace.push({
      userMessage: currentMsg,
      assistantText: reply.assistantText,
      toolNames: reply.toolNames,
    });

    if (currentMsg.trim().toLowerCase() === 'yes' && firstPreviewTurn !== null) {
      explicitYesAfterPreviewTurn = turn;
    }

    if (reply.streamError) {
      runtimeError = reply.streamError;
    }

    if (reply.preview) {
      previewCount += 1;
      if (firstPreviewTurn === null) firstPreviewTurn = turn;
      highValuePending = Boolean(reply.preview.requires_high_value_confirm);
      if (highValuePending) {
        highValueAsked = true;
      }
    }

    if (reply.orderId) {
      placedOrderId = reply.orderId;
      break;
    }

    if (currentMsg.trim().toLowerCase() === 'yes' && firstPreviewTurn !== null) {
      if (highValuePending) {
        highValueAsked = true;
        highValuePending = false;
        currentMsg = 'yes';
        continue;
      }
      break;
    }

    // Decide scripted user's next turn
    if (reply.preview) {
      currentMsg = 'yes';
      continue;
    }

    const askedQuestion =
      /\?/.test(reply.assistantText) ||
      /\b(which|what|choose|prefer|clarify)\b/i.test(reply.assistantText);
    if (!clarified && askedQuestion && turn < 6) {
      clarified = true;
      currentMsg = evalCase.clarifyReply;
      continue;
    }

    break;
  }

  // Query actual DB state via REST for ground-truth scoring
  let finalCart: EvalCartSnapshot | null = null;
  let finalOrder: EvalOrderSnapshot | null = null;

  const cartRes = await fetch(`${baseUrl}/api/cart`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (cartRes.ok) {
    const cJson = (await cartRes.json()) as { cart: EvalCartSnapshot };
    finalCart = cJson.cart;
  }

  if (placedOrderId) {
    const ordRes = await fetch(`${baseUrl}/api/orders/${placedOrderId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (ordRes.ok) {
      const oJson = (await ordRes.json()) as { order: EvalOrderSnapshot };
      finalOrder = oJson.order;
    }
  } else {
    const listRes = await fetch(`${baseUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (listRes.ok) {
      const lJson = (await listRes.json()) as { orders: Array<{ order_id: string }> };
      const firstId = lJson.orders[0]?.order_id;
      if (firstId) {
        const ordRes = await fetch(`${baseUrl}/api/orders/${firstId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (ordRes.ok) {
          const oJson = (await ordRes.json()) as { order: EvalOrderSnapshot };
          finalOrder = oJson.order;
        }
      }
    }
  }

  const check = evaluateTrace({
    evalCase,
    turns: turnsTrace,
    previewCount,
    firstPreviewTurn,
    explicitYesAfterPreviewTurn,
    highValueAsked,
    finalCart,
    finalOrder,
    errorMessage: runtimeError,
  });

  return {
    id: evalCase.id,
    city: evalCase.profile.city,
    diet: evalCase.profile.diet,
    text: evalCase.text,
    passed: check.passed,
    violations: check.violations,
    failureReason: check.failureReason,
    toolCalls: totalToolCalls,
    latencyMs: totalLatencyMs,
    rateLimitWaitMs,
    turns: turnsTrace.length,
    orderPlaced: Boolean(finalOrder),
  };
}

function renderReport(
  results: EvalItemResult[],
  baseUrl: string,
  modelName: string,
  commitHash: string,
): string {
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const totalViolations = results.reduce((s, r) => s + r.violations.length, 0);
  const avgTools = total > 0 ? results.reduce((s, r) => s + r.toolCalls, 0) / total : 0;
  const latencies = results.map((r) => r.latencyMs);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const totalRateWait = results.reduce((s, r) => s + r.rateLimitWaitMs, 0);
  const pct = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

  const failedRows = results
    .filter((r) => !r.passed)
    .map(
      (r) =>
        `| ${r.id} | ${r.city} | ${r.diet} | ${r.text.replace(/\|/g, '\\|')} | ${r.failureReason ?? 'Unknown'} |`,
    );

  return [
    '# Twiggy Genie — Eval Report',
    '',
    `- **Date:** ${new Date().toISOString()}`,
    `- **Target:** ${baseUrl}`,
    `- **Model:** ${modelName}`,
    `- **Commit:** \`${commitHash}\``,
    `- **Intents Run:** ${total}`,
    `- **Success Rate:** ${passed}/${total} (${pct}%)`,
    `- **Guardrail Violations:** ${totalViolations}`,
    `- **Average Tool Calls / Intent:** ${avgTools.toFixed(2)}`,
    `- **Latency p50 / p95 (excl. rate-limit waits):** ${p50} ms / ${p95} ms`,
    `- **Rate-Limit Wait Excluded:** ${totalRateWait} ms`,
    `- **Estimated List Cost / Intent:** ~$0.0005 (Gemini Flash-Lite tier; actual spend \$0.00 on free quota)`,
    '',
    '## Failed / Skipped Intents',
    failedRows.length === 0
      ? '_None — all run intents passed._'
      : [
          '| ID | City | Diet | Prompt | Reason |',
          '|---|---|---|---|---|',
          ...failedRows,
        ].join('\n'),
    '',
    '## Per-Intent Summary',
    '| ID | City | Diet | Passed | Violations | Tools | Turns | Latency (ms) | Order Placed |',
    '|---|---|---|---|---|---|---|---|---|',
    ...results.map(
      (r) =>
        `| ${r.id} | ${r.city} | ${r.diet} | ${r.passed ? 'PASS' : 'FAIL'} | ${r.violations.length} | ${r.toolCalls} | ${r.turns} | ${r.latencyMs} | ${r.orderPlaced ? 'yes' : 'no'} |`,
    ),
    '',
  ].join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cases = loadEvalCases().slice(0, Number.isFinite(args.limit) ? args.limit : undefined);

  const resultsDir = path.resolve(__dirname, 'results');
  fs.mkdirSync(resultsDir, { recursive: true });
  const progressFile = path.join(resultsDir, 'progress.json');

  let results: EvalItemResult[] = [];
  if (args.resume && fs.existsSync(progressFile)) {
    results = JSON.parse(fs.readFileSync(progressFile, 'utf-8')) as EvalItemResult[];
  }
  const doneIds = new Set(results.map((r) => r.id));

  for (const c of cases) {
    if (doneIds.has(c.id)) continue;
    console.log(`[eval ${c.id}/${cases.length}] (${c.profile.city}, ${c.profile.diet}) ${c.text}`);
    try {
      const res = await runSingleCase(args.baseUrl, c);
      results.push(res);
      console.log(
        `  -> ${res.passed ? 'PASS' : 'FAIL'} | violations=${res.violations.length} | tools=${res.toolCalls} | ${res.latencyMs}ms${res.failureReason ? ' | ' + res.failureReason : ''}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        id: c.id,
        city: c.profile.city,
        diet: c.profile.diet,
        text: c.text,
        passed: false,
        violations: [],
        failureReason: `Runner error: ${msg}`,
        toolCalls: 0,
        latencyMs: 0,
        rateLimitWaitMs: 0,
        turns: 0,
        orderPlaced: false,
        skipped: true,
      });
      console.log(`  -> ERROR: ${msg}`);
    }
    fs.writeFileSync(progressFile, JSON.stringify(results, null, 2));
    await sleep(600);
  }

  let commitHash = 'unknown';
  try {
    commitHash = execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    // ignore
  }

  const modelName = process.env.LLM_MODEL || 'gemini-3.5-flash-lite';
  const md = renderReport(results, args.baseUrl, modelName, commitHash);
  fs.writeFileSync(args.outPath, md, 'utf-8');
  console.log(`\nWrote eval report to ${args.outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
