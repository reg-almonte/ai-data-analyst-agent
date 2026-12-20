"use client";

import { useRef, useState } from "react";
import { Database, FileSpreadsheet, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SAMPLE_DATASETS } from "@/lib/sample-datasets";
import type { DataSourceMode } from "@/lib/types";

interface DataSourceBarProps {
  sourceMode: DataSourceMode;
  activeSampleId: string;
  csvFileName: string | null;
  postgresConnected: boolean;
  loading: boolean;
  onSelectSample: (sampleId: string) => void;
  onUploadCsv: (file: File) => void;
  onConnectPostgres: (uri: string) => Promise<void>;
}

export function DataSourceBar({
  sourceMode,
  activeSampleId,
  csvFileName,
  postgresConnected,
  loading,
  onSelectSample,
  onUploadCsv,
  onConnectPostgres,
}: DataSourceBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pgOpen, setPgOpen] = useState(false);
  const [pgUri, setPgUri] = useState("");
  const [pgError, setPgError] = useState<string | null>(null);
  const [pgTesting, setPgTesting] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    onUploadCsv(file);
    e.target.value = "";
  }

  async function handlePgSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPgError(null);
    setPgTesting(true);
    try {
      await onConnectPostgres(pgUri.trim());
      setPgOpen(false);
    } catch (err) {
      setPgError(
        err instanceof Error ? err.message : "Failed to connect to PostgreSQL."
      );
    } finally {
      setPgTesting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-card/50 px-4 py-2">
      <span className="text-xs font-medium text-muted-foreground">Data:</span>

      {SAMPLE_DATASETS.map((ds) => (
        <Button
          key={ds.id}
          size="sm"
          variant={
            sourceMode === "sample" && activeSampleId === ds.id
              ? "default"
              : "outline"
          }
          disabled={loading}
          onClick={() => onSelectSample(ds.id)}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
          {ds.label}
        </Button>
      ))}

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload CSV file"
      />
      <Button
        size="sm"
        variant={sourceMode === "csv" ? "default" : "outline"}
        disabled={loading}
        onClick={() => fileInputRef.current?.click()}
      >
        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        {sourceMode === "csv" && csvFileName ? csvFileName : "Upload CSV"}
      </Button>

      <Button
        size="sm"
        variant={sourceMode === "postgres" && postgresConnected ? "default" : "outline"}
        disabled={loading}
        onClick={() => setPgOpen(true)}
      >
        <Database className="h-3.5 w-3.5" aria-hidden="true" />
        {sourceMode === "postgres" && postgresConnected
          ? "PostgreSQL Connected"
          : "Connect PostgreSQL"}
      </Button>

      <Dialog open={pgOpen} onOpenChange={setPgOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" aria-hidden="true" />
              Connect Read-Only PostgreSQL
            </DialogTitle>
            <DialogDescription>
              Supports Supabase Session/Transaction Pooler (ports 6543 / 5432)
              and standard PostgreSQL URIs over SSL.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePgSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="pg-uri" className="text-xs font-medium">
                PostgreSQL Connection URI
              </label>
              <input
                id="pg-uri"
                type="password"
                required
                value={pgUri}
                onChange={(e) => setPgUri(e.target.value)}
                placeholder="postgresql://user:password@host:6543/postgres"
                className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Ephemeral session-only URI. Never persisted or logged. Enforces
                BEGIN READ ONLY + 8s statement_timeout.
              </p>
            </div>

            {pgError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {pgError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPgOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={pgTesting}>
                {pgTesting ? "Testing..." : "Test Connection & Load Schema"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
