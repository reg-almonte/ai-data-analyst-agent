"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  KeyRound,
  Moon,
  PanelLeftOpen,
  Send,
  Sparkles,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ByokDialog } from "@/components/byok-dialog";
import { DataSourceBar } from "@/components/data-source-bar";
import { MessageCard } from "@/components/message-card";
import { SchemaDrawer } from "@/components/schema-drawer";
import { runAnalystTurn } from "@/lib/agent-runner";
import { loadCsvIntoDuckDb } from "@/lib/duckdb-client";
import { SAMPLE_DATASETS } from "@/lib/sample-datasets";
import type {
  AnalystMessage,
  BudgetStatus,
  DataSourceMode,
  TableSchema,
} from "@/lib/types";

const BYOK_STORAGE_KEY = "analyst_agent_byok_key";
const MAX_CSV_BYTES = 10 * 1024 * 1024;

export function AnalystWorkspace() {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>("sample");
  const [activeSampleId, setActiveSampleId] = useState(SAMPLE_DATASETS[0].id);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [postgresUri, setPostgresUri] = useState<string>("");
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(true);
  const [schemaError, setSchemaError] = useState<string | null>(null);

  const [messages, setMessages] = useState<AnalystMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState("");

  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");
  const [budget, setBudget] = useState<BudgetStatus | null>(null);

  const loadSample = useCallback(async (sampleId: string) => {
    const ds = SAMPLE_DATASETS.find((s) => s.id === sampleId) ?? SAMPLE_DATASETS[0];
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const schema = await loadCsvIntoDuckDb(ds.tableName, ds.csv);
      setSourceMode("sample");
      setActiveSampleId(ds.id);
      setTables([schema]);
      setMessages([]);
    } catch (err) {
      setSchemaError(
        err instanceof Error ? err.message : "Failed to initialize DuckDB-WASM."
      );
    } finally {
      setSchemaLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedKey = sessionStorage.getItem(BYOK_STORAGE_KEY);
    if (savedKey) setByokKey(savedKey);

    fetch("/api/agent")
      .then((r) => r.json())
      .then((b: BudgetStatus) => setBudget(b))
      .catch(() => {});

    void loadSample(SAMPLE_DATASETS[0].id);
  }, [loadSample]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  async function handleUploadCsv(file: File) {
    if (file.size > MAX_CSV_BYTES) {
      setSchemaError("CSV file exceeds the 10 MB browser limit.");
      return;
    }
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const text = await file.text();
      const schema = await loadCsvIntoDuckDb(file.name, text);
      setSourceMode("csv");
      setCsvFileName(file.name);
      setTables([schema]);
      setMessages([]);
    } catch (err) {
      setSchemaError(
        err instanceof Error ? err.message : "Failed to load CSV into DuckDB-WASM."
      );
    } finally {
      setSchemaLoading(false);
    }
  }

  async function handleConnectPostgres(uri: string) {
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const res = await fetch("/api/db/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionString: uri }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Connection failed.");
      setPostgresUri(uri);
      setSourceMode("postgres");
      setTables(data.tables ?? []);
      setMessages([]);
    } finally {
      setSchemaLoading(false);
    }
  }

  function handleSaveKey(key: string) {
    setByokKey(key);
    if (key) {
      sessionStorage.setItem(BYOK_STORAGE_KEY, key);
    } else {
      sessionStorage.removeItem(BYOK_STORAGE_KEY);
    }
  }

  async function handleAsk(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || running || tables.length === 0) return;

    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: trimmed },
    ]);
    setRunning(true);
    setRunStatus("Starting analysis...");

    try {
      const reply = await runAnalystTurn({
        question: trimmed,
        sourceMode,
        tables,
        postgresUri: sourceMode === "postgres" ? postgresUri : undefined,
        byokApiKey: byokKey || undefined,
        onStatus: setRunStatus,
        onBudget: setBudget,
      });
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "",
          error: err instanceof Error ? err.message : "Unexpected error.",
        },
      ]);
    } finally {
      setRunning(false);
      setRunStatus("");
    }
  }

  const activeSample = SAMPLE_DATASETS.find((s) => s.id === activeSampleId);
  const showByokBanner = Boolean(budget?.byokOnly && !byokKey);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          {!drawerOpen && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open schema inspector"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          <h1 className="text-sm font-semibold tracking-tight sm:text-base">
            AI Data Analyst Agent
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setByokOpen(true)}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            {byokKey ? "BYOK Active" : "API Key / Budget"}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDarkMode((v) => !v)}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      </header>

      <DataSourceBar
        sourceMode={sourceMode}
        activeSampleId={activeSampleId}
        csvFileName={csvFileName}
        postgresConnected={Boolean(postgresUri)}
        loading={schemaLoading || running}
        onSelectSample={(id) => void loadSample(id)}
        onUploadCsv={(file) => void handleUploadCsv(file)}
        onConnectPostgres={handleConnectPostgres}
      />

      {showByokBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b bg-destructive/10 px-4 py-2 text-xs text-destructive"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Hosted demo budget reached or unavailable. Switch to BYOK to continue.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setByokOpen(true)}
          >
            Add Groq / Gemini Key
          </Button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        <SchemaDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          loading={schemaLoading}
          sourceMode={sourceMode}
          tables={tables}
        />

        <main
          className="flex flex-1 flex-col overflow-hidden"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file && file.name.toLowerCase().endsWith(".csv")) {
              void handleUploadCsv(file);
            }
          }}
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {schemaError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                {schemaError}
              </div>
            )}

            {messages.length === 0 && !running && (
              <div className="mx-auto max-w-2xl space-y-4 py-8 text-center">
                <h2 className="text-lg font-semibold">
                  Ask plain-English questions about your data
                </h2>
                <p className="text-sm text-muted-foreground">
                  {sourceMode === "sample" && activeSample
                    ? activeSample.description
                    : sourceMode === "postgres"
                    ? "Connected to PostgreSQL in strict read-only mode (8s timeout)."
                    : "Your CSV is loaded locally in DuckDB-WASM. Nothing leaves your browser for SQL or Python execution."}
                </p>

                {sourceMode === "sample" && activeSample && (
                  <div className="grid gap-2 pt-2 text-left sm:grid-cols-2">
                    {activeSample.starterQuestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={schemaLoading}
                        onClick={() => void handleAsk(q)}
                        className="rounded-lg border bg-card p-3 text-xs transition-colors hover:border-primary/50 hover:bg-accent/40 disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mx-auto max-w-4xl space-y-4">
              {messages.map((msg) => (
                <MessageCard
                  key={msg.id}
                  message={msg}
                  onFollowUp={(q) => void handleAsk(q)}
                />
              ))}

              {running && (
                <div
                  aria-busy="true"
                  className="space-y-3 rounded-lg border bg-card p-4"
                >
                  <p className="font-mono text-xs text-primary">{runStatus}</p>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-40 w-full" />
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(input);
            }}
            className="border-t bg-card p-4"
          >
            <div className="mx-auto flex max-w-4xl gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={schemaLoading || running || tables.length === 0}
                placeholder="Ask a question (e.g., 'Plot monthly revenue by region')..."
                aria-label="Ask a data analysis question"
                className="flex-1 rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              />
              <Button
                type="submit"
                disabled={
                  !input.trim() || schemaLoading || running || tables.length === 0
                }
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Analyze
              </Button>
            </div>
          </form>
        </main>
      </div>

      <ByokDialog
        open={byokOpen}
        onOpenChange={setByokOpen}
        apiKey={byokKey}
        onSaveKey={handleSaveKey}
        budget={budget}
      />
    </div>
  );
}
