"use client";

import { Database, PanelLeftClose, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DataSourceMode, TableSchema } from "@/lib/types";

interface SchemaDrawerProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  sourceMode: DataSourceMode;
  tables: TableSchema[];
}

export function SchemaDrawer({
  open,
  onClose,
  loading,
  sourceMode,
  tables,
}: SchemaDrawerProps) {
  if (!open) return null;

  return (
    <aside
      aria-label="Schema Inspector"
      className="flex w-full shrink-0 flex-col border-r bg-card md:w-80"
    >
      <div className="flex h-12 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Schema Inspector
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Collapse schema inspector"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex items-center justify-between rounded-md bg-secondary/60 px-3 py-2 text-xs">
          <span className="text-muted-foreground">Engine</span>
          <span className="font-mono font-medium">
            {sourceMode === "postgres" ? "PostgreSQL (RO)" : "DuckDB-WASM"}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading schema">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : tables.length === 0 ? (
          <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
            No tables loaded yet. Select a sample dataset, upload a CSV, or
            connect a PostgreSQL database.
          </div>
        ) : (
          tables.map((table) => (
            <div key={table.name} className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 truncate">
                  <Table2
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="truncate font-mono text-xs font-semibold">
                    {table.name}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {table.rowCount.toLocaleString()} rows
                </span>
              </div>

              <ul className="space-y-1 border-t pt-2">
                {table.columns.map((col) => (
                  <li
                    key={col.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-mono">{col.name}</span>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {col.type}
                    </span>
                  </li>
                ))}
              </ul>

              {table.sampleRows.length > 0 && (
                <div className="border-t pt-2">
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                    Sample rows ({table.sampleRows.length})
                  </p>
                  <div className="overflow-x-auto rounded border">
                    <table className="w-full text-left font-mono text-[10px]">
                      <thead className="bg-muted/60">
                        <tr>
                          {table.columns.slice(0, 4).map((c) => (
                            <th key={c.name} className="px-2 py-1 font-medium">
                              {c.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.sampleRows.slice(0, 3).map((row, idx) => (
                          <tr key={idx} className="border-t">
                            {table.columns.slice(0, 4).map((c) => (
                              <td
                                key={c.name}
                                className="max-w-[90px] truncate px-2 py-1"
                              >
                                {String(row[c.name] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
