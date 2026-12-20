import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  checkHostedQuota,
  getBudgetStatus,
  getHostedProvider,
  recordHostedUsage,
} from "@/lib/budget-guard";
import type { AgentAction, ChartSpec } from "@/lib/types";

const MAX_STEPS = 4;

const requestSchema = z.object({
  question: z.string().min(1).max(2000),
  sourceMode: z.enum(["sample", "csv", "postgres"]),
  schema: z.array(
    z.object({
      name: z.string(),
      columns: z.array(z.object({ name: z.string(), type: z.string() })),
      rowCount: z.number(),
    })
  ),
  stepIndex: z.number().int().min(0).max(MAX_STEPS - 1),
  history: z
    .array(
      z.object({
        step: z.number(),
        tool: z.enum(["run_sql", "run_python"]),
        input: z.string(),
        output: z.string(),
        error: z.string().optional(),
      })
    )
    .max(MAX_STEPS),
  byokApiKey: z.string().trim().optional(),
});

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

function buildSystemPrompt(
  sourceMode: string,
  stepIndex: number,
  schemaSummary: string
): string {
  const dialect = sourceMode === "postgres" ? "PostgreSQL" : "DuckDB SQL";
  const forceFinal =
    stepIndex >= MAX_STEPS - 1
      ? "\nIMPORTANT: This is your FINAL step (step 4/4). You MUST return action=\"final\" using the results gathered so far."
      : "";

  return `You are an expert AI Data Analyst Agent.
Active SQL dialect: ${dialect}.
Available tables & schema:
${schemaSummary}

You operate in an iterative tool loop (max ${MAX_STEPS} steps). You MUST respond with a single valid JSON object matching ONE of these shapes:

1) Run read-only SQL:
{"action":"run_sql","thought":"short reason","sql":"SELECT ..."}

2) Run Python (pandas as pd, numpy as np, matplotlib.pyplot as plt; latest SQL result is loaded in DataFrame \`df\`):
{"action":"run_python","thought":"short reason","code":"print(df.describe())"}

3) Final answer (plain English + optional Recharts spec + 2-3 follow-up questions):
{
  "action":"final",
  "thought":"short verification note",
  "answer":"Concise, accurate plain-English answer citing verified numbers.",
  "chart":{
    "type":"bar|line|area|scatter|pie",
    "title":"Chart title",
    "xKey":"category_or_date_col",
    "yKeys":["numeric_col"],
    "data":[{"category_or_date_col":"A","numeric_col":123}]
  },
  "followUps":["Follow-up question 1","Follow-up question 2"]
}

Rules:
- Only write read-only SELECT or WITH SQL queries. Never mutate data.
- Prefer Recharts \`chart\` JSON for standard bar/line/area/scatter/pie charts; use \`run_python\` with matplotlib only for statistical plots (heatmaps, boxplots, regressions) or statistical transforms.
- If a tool returned an error, diagnose and self-correct in the next step.
- Omit \`chart\` when a visualization is not helpful.${forceFinal}`;
}

const VALID_CHART_TYPES = new Set(["bar", "line", "area", "scatter", "pie"]);

function sanitizeChart(raw: unknown): ChartSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const c = raw as Record<string, unknown>;
  if (
    typeof c.type === "string" &&
    VALID_CHART_TYPES.has(c.type) &&
    typeof c.xKey === "string" &&
    Array.isArray(c.yKeys) &&
    c.yKeys.length > 0 &&
    Array.isArray(c.data) &&
    c.data.length > 0
  ) {
    return {
      type: c.type as "bar" | "line" | "area" | "scatter" | "pie",
      title: typeof c.title === "string" ? c.title : "Chart",
      xKey: c.xKey,
      yKeys: c.yKeys.map(String),
      data: c.data as Record<string, unknown>[],
    };
  }
  return undefined;
}

function parseAgentJson(raw: string): AgentAction {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned);
  if (parsed?.action === "run_sql" && typeof parsed.sql === "string") {
    return {
      action: "run_sql",
      thought: String(parsed.thought ?? "Running SQL query"),
      sql: parsed.sql,
    };
  }
  if (parsed?.action === "run_python" && typeof parsed.code === "string") {
    return {
      action: "run_python",
      thought: String(parsed.thought ?? "Running Python analysis"),
      code: parsed.code,
    };
  }
  if (parsed?.action === "final" && typeof parsed.answer === "string") {
    return {
      action: "final",
      thought: String(parsed.thought ?? "Synthesizing final answer"),
      answer: parsed.answer,
      chart: sanitizeChart(parsed.chart),
      followUps: Array.isArray(parsed.followUps)
        ? parsed.followUps.slice(0, 3).map(String)
        : undefined,
    };
  }
  throw new Error("Agent returned an unexpected JSON action shape.");
}

const GROQ_PREFERRED_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.1-8b-instant",
];

const GROQ_EXCLUDED_PATTERN =
  /whisper|guard|safeguard|tts|playai|orpheus|embed|rerank|compound/i;

let cachedGroqModel: { id: string; expiresAt: number } | null = null;

async function resolveGroqModel(apiKey: string): Promise<string> {
  const configured = process.env.GROQ_MODEL?.trim();
  if (configured) return configured;

  if (cachedGroqModel && Date.now() < cachedGroqModel.expiresAt) {
    return cachedGroqModel.id;
  }

  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = await res.json();
      const ids: string[] = Array.isArray(data?.data)
        ? data.data
            .map((m: { id?: string }) => m.id)
            .filter(
              (id: unknown): id is string =>
                typeof id === "string" && !GROQ_EXCLUDED_PATTERN.test(id)
            )
        : [];

      const picked =
        GROQ_PREFERRED_MODELS.find((m) => ids.includes(m)) ??
        ids.find((id) => /gpt-oss|qwen|llama/i.test(id)) ??
        ids[0];

      if (picked) {
        cachedGroqModel = { id: picked, expiresAt: Date.now() + 3600_000 };
        return picked;
      }
    }
  } catch {
    // Fall back to current free-tier default below
  }

  return GROQ_PREFERRED_MODELS[0];
}

async function callGroq(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404) cachedGroqModel = null;
    const errMsg =
      data?.error?.message ||
      (res.status === 429
        ? "Groq free-tier rate limit reached. Wait a moment or add your own API key in Settings."
        : `Groq API error (${res.status}).`);
    throw new Error(errMsg);
  }

  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("Groq returned an empty response.");

  return {
    text,
    inputTokens: data?.usage?.prompt_tokens ?? 0,
    outputTokens: data?.usage?.completion_tokens ?? 0,
  };
}

export async function GET(req: Request) {
  const ip = getClientIp(req);
  return NextResponse.json(getBudgetStatus(ip));
}

export async function POST(req: Request) {
  const ip = getClientIp(req);

  try {
    const json = await req.json();
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid agent request." },
        { status: 400 }
      );
    }

    const { question, sourceMode, schema, stepIndex, history, byokApiKey } =
      parsed.data;

    const usingByok = Boolean(byokApiKey);
    if (!usingByok) {
      const quota = checkHostedQuota(ip);
      if (!quota.allowed) {
        return NextResponse.json(
          { error: quota.error, budget: getBudgetStatus(ip) },
          { status: quota.statusCode ?? 402 }
        );
      }
    }

    const provider: "groq" | "gemini" = usingByok
      ? byokApiKey!.startsWith("gsk_")
        ? "groq"
        : "gemini"
      : getHostedProvider()!;

    const apiKey = usingByok
      ? byokApiKey!
      : provider === "groq"
      ? process.env.GROQ_API_KEY!.trim()
      : process.env.GEMINI_API_KEY!.trim();

    const schemaSummary = schema
      .map(
        (t) =>
          `- ${t.name} (${t.rowCount} rows): ${t.columns
            .map((c) => `${c.name} (${c.type})`)
            .join(", ")}`
      )
      .join("\n");

    const historyText =
      history.length === 0
        ? "No tool steps executed yet."
        : history
            .map(
              (h) =>
                `Step ${h.step} [${h.tool}]\nInput:\n${h.input}\n${
                  h.error ? `Error: ${h.error}` : `Output:\n${h.output}`
                }`
            )
            .join("\n\n");

    const systemPrompt = buildSystemPrompt(sourceMode, stepIndex, schemaSummary);
    const userPrompt = `User question: ${question}\n\nExecution history (current step ${
      stepIndex + 1
    }/${MAX_STEPS}):\n${historyText}`;

    let text: string;
    let inputTokens = 800;
    let outputTokens = 300;

    if (provider === "groq") {
      const groqModel = await resolveGroqModel(apiKey);
      const groqRes = await callGroq(apiKey, groqModel, systemPrompt, userPrompt);
      text = groqRes.text;
      inputTokens = groqRes.inputTokens;
      outputTokens = groqRes.outputTokens;
    } else {
      const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });
      if (!response.text) {
        throw new Error("Gemini returned an empty response.");
      }
      text = response.text;
      inputTokens = response.usageMetadata?.promptTokenCount ?? 800;
      outputTokens = response.usageMetadata?.candidatesTokenCount ?? 300;
    }

    if (!usingByok) {
      recordHostedUsage(ip, inputTokens, outputTokens, stepIndex === 0, provider);
    }

    const decision = parseAgentJson(text);
    return NextResponse.json({
      decision,
      budget: getBudgetStatus(ip),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Agent orchestration failed.";
    return NextResponse.json(
      { error: message, budget: getBudgetStatus(ip) },
      { status: 500 }
    );
  }
}
