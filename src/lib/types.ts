export type DataSourceMode = "sample" | "csv" | "postgres";

export interface ColumnInfo {
  name: string;
  type: string;
}

export interface TableSchema {
  name: string;
  columns: ColumnInfo[];
  rowCount: number;
  sampleRows: Record<string, unknown>[];
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated?: boolean;
  executionMs: number;
}

export interface PythonResult {
  stdout: string;
  imageBase64?: string;
  executionMs: number;
}

export type ChartType = "bar" | "line" | "area" | "scatter" | "pie";

export interface ChartSpec {
  type: ChartType;
  title: string;
  xKey: string;
  yKeys: string[];
  data: Record<string, unknown>[];
}

export interface AgentTraceStep {
  step: number;
  tool: "run_sql" | "run_python" | "final";
  thought: string;
  input?: string;
  outputSummary: string;
  durationMs: number;
  error?: string;
}

export interface AnalystMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sql?: string;
  python?: string;
  table?: QueryResult;
  chart?: ChartSpec;
  imageBase64?: string;
  trace?: AgentTraceStep[];
  followUps?: string[];
  error?: string;
}

export interface BudgetStatus {
  usedUsd: number;
  limitUsd: number;
  dailyLimit: number;
  remainingRequests: number;
  byokOnly: boolean;
  hasHostedKey: boolean;
  hostedProvider?: "groq" | "gemini" | null;
}

export type AgentAction =
  | {
      action: "run_sql";
      thought: string;
      sql: string;
    }
  | {
      action: "run_python";
      thought: string;
      code: string;
    }
  | {
      action: "final";
      thought: string;
      answer: string;
      chart?: ChartSpec;
      followUps?: string[];
    };
