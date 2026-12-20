"use client";

import { useState } from "react";
import { Check, Code2, Copy, Database, ListTree } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ChartRenderer } from "@/components/chart-renderer";
import type { AnalystMessage } from "@/lib/types";

interface MessageCardProps {
  message: AnalystMessage;
  onFollowUp: (question: string) => void;
}

export function MessageCard({ message, onFollowUp }: MessageCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-2xl rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {message.content}
        </div>
      </div>
    );
  }

  async function copyText(label: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1500);
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      {message.error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {message.error}
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">
          {message.content}
        </p>
      )}

      <ChartRenderer
        chart={message.chart}
        imageBase64={message.imageBase64}
        table={message.table}
      />

      {(message.sql || message.python || (message.trace && message.trace.length > 0)) && (
        <Accordion type="multiple" className="space-y-2 pt-1">
          {message.sql && (
            <AccordionItem value="sql">
              <AccordionTrigger>
                <span className="inline-flex items-center gap-2">
                  <Database className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Generated SQL Query
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="mb-2 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => copyText("sql", message.sql!)}
                  >
                    {copiedField === "sql" ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedField === "sql" ? "Copied" : "Copy SQL"}
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded bg-muted p-3 font-mono text-xs">
                  {message.sql}
                </pre>
              </AccordionContent>
            </AccordionItem>
          )}

          {message.python && (
            <AccordionItem value="python">
              <AccordionTrigger>
                <span className="inline-flex items-center gap-2">
                  <Code2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Generated Python Code
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="mb-2 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => copyText("python", message.python!)}
                  >
                    {copiedField === "python" ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedField === "python" ? "Copied" : "Copy Python"}
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded bg-muted p-3 font-mono text-xs">
                  {message.python}
                </pre>
              </AccordionContent>
            </AccordionItem>
          )}

          {message.trace && message.trace.length > 0 && (
            <AccordionItem value="trace">
              <AccordionTrigger>
                <span className="inline-flex items-center gap-2">
                  <ListTree className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Agent Step Trace ({message.trace.length} steps)
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <ol className="space-y-2">
                  {message.trace.map((step) => (
                    <li
                      key={`${step.step}-${step.tool}`}
                      className="rounded border bg-background p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold">
                          Step {step.step} · {step.tool}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {step.durationMs}ms
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {step.thought}
                      </p>
                      <p className="mt-1 font-mono text-[11px]">
                        {step.error ? `Error: ${step.error}` : step.outputSummary}
                      </p>
                    </li>
                  ))}
                </ol>
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
      )}

      {message.followUps && message.followUps.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {message.followUps.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onFollowUp(q)}
              className="rounded-full border bg-secondary/50 px-3 py-1 text-xs text-secondary-foreground transition-colors hover:bg-secondary"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
