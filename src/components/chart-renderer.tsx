"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ChartSpec, QueryResult } from "@/lib/types";

const CHART_COLORS = [
  "hsl(var(--primary))",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
];

interface ChartRendererProps {
  chart?: ChartSpec;
  imageBase64?: string;
  table?: QueryResult;
}

export function ChartRenderer({
  chart,
  imageBase64,
  table,
}: ChartRendererProps) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const sortedRows = useMemo(() => {
    if (!table) return [];
    if (!sortCol) return table.rows;
    return [...table.rows].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av === bv) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
  }, [table, sortCol, sortAsc]);

  const hasVisual = Boolean(chart?.data?.length || imageBase64);
  const hasTable = Boolean(table && table.columns.length > 0);
  if (!hasVisual && !hasTable) return null;

  function toggleSort(col: string) {
    if (sortCol === col) {
      setSortAsc((v) => !v);
    } else {
      setSortCol(col);
      setSortAsc(true);
    }
  }

  return (
    <Tabs defaultValue={hasVisual ? "visual" : "table"} className="mt-3">
      <TabsList>
        {hasVisual && <TabsTrigger value="visual">Visualization</TabsTrigger>}
        {hasTable && (
          <TabsTrigger value="table">
            Data Table ({table!.rowCount}
            {table!.truncated ? "+" : ""})
          </TabsTrigger>
        )}
      </TabsList>

      {hasVisual && (
        <TabsContent value="visual" className="rounded-md border bg-background p-4">
          {imageBase64 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Python (matplotlib) Statistical Plot
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/png;base64,${imageBase64}`}
                alt={chart?.title || "Generated statistical plot"}
                className="max-h-[420px] w-auto rounded border"
              />
            </div>
          ) : chart && chart.data.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold">{chart.title}</p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {renderRechart(chart)}
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}
        </TabsContent>
      )}

      {hasTable && (
        <TabsContent value="table" className="rounded-md border bg-background">
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  {table!.columns.map((col) => (
                    <th key={col} className="border-b px-3 py-2 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className="inline-flex items-center gap-1 hover:text-primary"
                      >
                        {col}
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRows.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="border-b last:border-0 hover:bg-muted/40">
                    {table!.columns.map((col) => (
                      <td
                        key={col}
                        className="max-w-[200px] truncate px-3 py-1.5"
                      >
                        {row[col] == null ? "—" : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table!.rowCount > 100 && (
            <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">
              Showing first 100 of {table!.rowCount} rows.
            </p>
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}

function renderRechart(chart: ChartSpec): React.ReactElement {
  const { type, xKey, yKeys, data } = chart;
  const tooltipStyle = {
    backgroundColor: "hsl(var(--popover))",
    borderColor: "hsl(var(--border))",
    color: "hsl(var(--popover-foreground))",
    fontSize: "12px",
    borderRadius: "6px",
  };

  if (type === "line") {
    return (
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend />
        {yKeys.map((k, i) => (
          <Line
            key={k}
            type="monotone"
            dataKey={k}
            stroke={CHART_COLORS[i % CHART_COLORS.length]}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        ))}
      </LineChart>
    );
  }

  if (type === "area") {
    return (
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend />
        {yKeys.map((k, i) => (
          <Area
            key={k}
            type="monotone"
            dataKey={k}
            stroke={CHART_COLORS[i % CHART_COLORS.length]}
            fill={CHART_COLORS[i % CHART_COLORS.length]}
            fillOpacity={0.2}
          />
        ))}
      </AreaChart>
    );
  }

  if (type === "scatter") {
    return (
      <ScatterChart>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey={xKey} name={xKey} tick={{ fontSize: 11 }} />
        <YAxis dataKey={yKeys[0]} name={yKeys[0]} tick={{ fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Scatter data={data} fill={CHART_COLORS[0]} />
      </ScatterChart>
    );
  }

  if (type === "pie") {
    return (
      <PieChart>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend />
        <Pie
          data={data}
          dataKey={yKeys[0]}
          nameKey={xKey}
          cx="50%"
          cy="50%"
          outerRadius={95}
          label
        >
          {data.map((_, idx) => (
            <Cell
              key={idx}
              fill={CHART_COLORS[idx % CHART_COLORS.length]}
            />
          ))}
        </Pie>
      </PieChart>
    );
  }

  return (
    <BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
      <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
      <YAxis tick={{ fontSize: 11 }} />
      <Tooltip contentStyle={tooltipStyle} />
      <Legend />
      {yKeys.map((k, i) => (
        <Bar
          key={k}
          dataKey={k}
          fill={CHART_COLORS[i % CHART_COLORS.length]}
          radius={[4, 4, 0, 0]}
        />
      ))}
    </BarChart>
  );
}
