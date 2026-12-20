"use client";

import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BudgetStatus } from "@/lib/types";

interface ByokDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apiKey: string;
  onSaveKey: (key: string) => void;
  budget: BudgetStatus | null;
}

export function ByokDialog({
  open,
  onOpenChange,
  apiKey,
  onSaveKey,
  budget,
}: ByokDialogProps) {
  const [draft, setDraft] = useState(apiKey);

  useEffect(() => {
    if (open) setDraft(apiKey);
  }, [open, apiKey]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onSaveKey(draft.trim());
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            API Key (BYOK) & Demo Budget
          </DialogTitle>
          <DialogDescription>
            Paste a Groq (gsk_...) or Gemini (AIza...) API key. It stays in
            browser session memory only and is never stored on the server.
          </DialogDescription>
        </DialogHeader>

        {budget && (
          <div className="mb-4 space-y-1.5 rounded-md border bg-secondary/40 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Hosted provider</span>
              <span className="font-mono font-medium">
                {budget.hostedProvider === "groq"
                  ? "Groq (Free Tier)"
                  : budget.hostedProvider === "gemini"
                  ? "Gemini Flash"
                  : "None (BYOK only)"}
              </span>
            </div>
            {budget.hostedProvider === "gemini" && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hosted monthly meter</span>
                <span className="font-mono font-medium">
                  ${budget.usedUsd.toFixed(4)} / ${budget.limitUsd.toFixed(2)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Remaining demo requests today
              </span>
              <span className="font-mono font-medium">
                {budget.remainingRequests} / {budget.dailyLimit}
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="byok-key" className="text-xs font-medium">
              Personal Groq or Gemini API Key (optional)
            </label>
            <input
              id="byok-key"
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="gsk_... (Groq) or AIza... (Gemini)"
              className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Cleared automatically when you close this tab.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            {apiKey && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft("");
                  onSaveKey("");
                  onOpenChange(false);
                }}
              >
                Clear Key
              </Button>
            )}
            <Button type="submit" size="sm">
              Save Key
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
