import { runDuckDbQuery } from "./duckdb-client";
import { runPyodide } from "./pyodide-client";
import type {
  AgentAction,
  AgentTraceStep,
  AnalystMessage,
  BudgetStatus,
  DataSourceMode,
  QueryResult,
  TableSchema,
} from "./types";

const MAX_STEPS = 4;

interface RunAnalystParams {
  question: string;
  sourceMode: DataSourceMode;
  tables: TableSchema[];
  postgresUri?: string;
  byokApiKey?: string;
  onStatus: (status: string) => void;
  onBudget: (budget: BudgetStatus) => void;
}

export async function runAnalystTurn(
  params: RunAnalystParams
): Promise<AnalystMessage> {
  const {
    question,
    sourceMode,
    tables,
    postgresUri,
    byokApiKey,
    onStatus,
    onBudget,
  } = params;

  const history: {
    step: number;
    tool: "run_sql" | "run_python";
    input: string;
    output: string;
    error?: string;
  }[] = [];
  const trace: AgentTraceStep[] = [];

  let lastSql: string | undefined;
  let lastPython: string | undefined;
  let lastTable: QueryResult | undefined;
  let lastImage: string | undefined;

  const compactSchema = tables.map((t) => ({
    name: t.name,
    columns: t.columns,
    rowCount: t.rowCount,
  }));

  for (let stepIndex = 0; stepIndex < MAX_STEPS; stepIndex++) {
    onStatus(`Step ${stepIndex + 1}/${MAX_STEPS}: Planning with Gemini Flash...`);

    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        sourceMode,
        schema: compactSchema,
        stepIndex,
        history,
        byokApiKey: byokApiKey || undefined,
      }),
    });

    const data = await res.json();
    if (data.budget) onBudget(data.budget);

    if (!res.ok) {
      return {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "",
        error: data.error || "Agent request failed.",
        trace,
      };
    }

    const decision: AgentAction = data.decision;

    if (decision.action === "final") {
      trace.push({
        step: stepIndex + 1,
        tool: "final",
        thought: decision.thought,
        outputSummary: "Synthesized verified answer.",
        durationMs: 0,
      });

      return {
        id: crypto.randomUUID(),
        role: "assistant",
        content: decision.answer,
        sql: lastSql,
        python: lastPython,
        table: lastTable,
        chart: decision.chart,
        imageBase64: lastImage,
        trace,
        followUps: decision.followUps,
      };
    }

    if (decision.action === "run_sql") {
      lastSql = decision.sql;
      onStatus(
        `Step ${stepIndex + 1}/${MAX_STEPS}: Running SQL (${
          sourceMode === "postgres" ? "PostgreSQL RO" : "DuckDB-WASM"
        })...`
      );
      const start = performance.now();
      try {
        const result =
          sourceMode === "postgres"
            ? await runRemotePostgresSql(postgresUri || "", decision.sql)
            : await runDuckDbQuery(decision.sql);

        lastTable = result;
        const preview = JSON.stringify({
          columns: result.columns,
          rowCount: result.rowCount,
          rows: result.rows.slice(0, 30),
        });
        const durationMs = Math.round(performance.now() - start);
        history.push({
          step: stepIndex + 1,
          tool: "run_sql",
          input: decision.sql,
          output: preview,
        });
        trace.push({
          step: stepIndex + 1,
          tool: "run_sql",
          thought: decision.thought,
          input: decision.sql,
          outputSummary: `Returned ${result.rowCount} rows in ${result.executionMs}ms.`,
          durationMs,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        history.push({
          step: stepIndex + 1,
          tool: "run_sql",
          input: decision.sql,
          output: "",
          error: msg,
        });
        trace.push({
          step: stepIndex + 1,
          tool: "run_sql",
          thought: decision.thought,
          input: decision.sql,
          outputSummary: "SQL error — self-correcting",
          durationMs: Math.round(performance.now() - start),
          error: msg,
        });
      }
      continue;
    }

    if (decision.action === "run_python") {
      lastPython = decision.code;
      onStatus(
        `Step ${stepIndex + 1}/${MAX_STEPS}: Running Python in Pyodide WASM...`
      );
      const start = performance.now();
      try {
        const rowsForPy =
          lastTable?.rows ?? tables[0]?.sampleRows ?? [];
        const pyRes = await runPyodide(decision.code, rowsForPy);
        if (pyRes.imageBase64) lastImage = pyRes.imageBase64;

        const outputSummary = pyRes.stdout
          ? pyRes.stdout.slice(0, 1500)
          : pyRes.imageBase64
          ? "Generated matplotlib PNG chart."
          : "Completed with no stdout.";
        history.push({
          step: stepIndex + 1,
          tool: "run_python",
          input: decision.code,
          output: outputSummary,
        });
        trace.push({
          step: stepIndex + 1,
          tool: "run_python",
          thought: decision.thought,
          input: decision.code,
          outputSummary: pyRes.imageBase64
            ? `Executed in ${pyRes.executionMs}ms (generated PNG).`
            : `Executed in ${pyRes.executionMs}ms.`,
          durationMs: Math.round(performance.now() - start),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        history.push({
          step: stepIndex + 1,
          tool: "run_python",
          input: decision.code,
          output: "",
          error: msg,
        });
        trace.push({
          step: stepIndex + 1,
          tool: "run_python",
          thought: decision.thought,
          input: decision.code,
          outputSummary: "Python error — self-correcting",
          durationMs: Math.round(performance.now() - start),
          error: msg,
        });
      }
    }
  }

  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content:
      "Reached the 4-step agent limit. Review the SQL/Python output and data table below.",
    sql: lastSql,
    python: lastPython,
    table: lastTable,
    imageBase64: lastImage,
    trace,
  };
}

async function runRemotePostgresSql(
  connectionString: string,
  sql: string
): Promise<QueryResult> {
  const res = await fetch("/api/db/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ connectionString, sql }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "PostgreSQL query failed.");
  }
  return data as QueryResult;
}
