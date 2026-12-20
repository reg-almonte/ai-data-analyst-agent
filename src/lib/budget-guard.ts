import type { BudgetStatus } from "./types";

// shortcut: in-memory per-instance budget and IP rate limiter, upgrade to Upstash Redis or Supabase if scaling across multiple serverless instances

const INPUT_COST_PER_M = 0.1; // Gemini Flash input USD per 1M tokens
const OUTPUT_COST_PER_M = 0.4; // Gemini Flash output USD per 1M tokens

interface BudgetState {
  monthKey: string;
  usedUsd: number;
  dayKey: string;
  ipCounts: Map<string, number>;
}

const state: BudgetState = {
  monthKey: currentMonthKey(),
  usedUsd: 0,
  dayKey: currentDayKey(),
  ipCounts: new Map(),
};

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function currentDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function rollWindowsIfNeeded(): void {
  const m = currentMonthKey();
  if (state.monthKey !== m) {
    state.monthKey = m;
    state.usedUsd = 0;
  }
  const d = currentDayKey();
  if (state.dayKey !== d) {
    state.dayKey = d;
    state.ipCounts.clear();
  }
}

function getDailyLimit(): number {
  const parsed = Number(process.env.DAILY_IP_REQUEST_LIMIT ?? 25);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 25;
}

function getBudgetLimitUsd(): number {
  const parsed = Number(process.env.MONTHLY_BUDGET_SHUTOFF_USD ?? 9.0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 9.0;
}

export function getBudgetStatus(ip: string): BudgetStatus {
  rollWindowsIfNeeded();
  const dailyLimit = getDailyLimit();
  const limitUsd = getBudgetLimitUsd();
  const hasHostedKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const usedCount = state.ipCounts.get(ip) ?? 0;
  const remainingRequests = Math.max(0, dailyLimit - usedCount);
  const byokOnly = !hasHostedKey || state.usedUsd >= limitUsd;

  return {
    usedUsd: Number(state.usedUsd.toFixed(4)),
    limitUsd,
    dailyLimit,
    remainingRequests,
    byokOnly,
    hasHostedKey,
  };
}

export function checkHostedQuota(ip: string): {
  allowed: boolean;
  statusCode?: number;
  error?: string;
} {
  const status = getBudgetStatus(ip);
  if (!status.hasHostedKey) {
    return {
      allowed: false,
      statusCode: 402,
      error:
        "Hosted demo key is not configured. Please add your own Gemini API key (BYOK) in Settings.",
    };
  }
  if (status.byokOnly) {
    return {
      allowed: false,
      statusCode: 402,
      error: `Monthly hosted demo budget ($${status.limitUsd.toFixed(2)}) reached. Please switch to BYOK in Settings to continue.`,
    };
  }
  if (status.remainingRequests <= 0) {
    return {
      allowed: false,
      statusCode: 429,
      error: `Daily demo limit (${status.dailyLimit} requests/day) reached for your IP. Add your own Gemini API key (BYOK) in Settings for unlimited use.`,
    };
  }
  return { allowed: true };
}

export function recordHostedUsage(
  ip: string,
  inputTokens: number,
  outputTokens: number,
  countRequest: boolean
): void {
  rollWindowsIfNeeded();
  if (countRequest) {
    state.ipCounts.set(ip, (state.ipCounts.get(ip) ?? 0) + 1);
  }
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * INPUT_COST_PER_M +
    (Math.max(0, outputTokens) / 1_000_000) * OUTPUT_COST_PER_M;
  state.usedUsd += cost;
}
