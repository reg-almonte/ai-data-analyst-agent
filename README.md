# AI Data Analyst Agent

An interactive, portfolio-ready AI Data Analyst web app that lets you upload CSVs, explore curated sample datasets, or connect a read-only PostgreSQL database, ask questions in plain English, and get verified SQL queries, Python statistical analysis, and interactive charts.

- **Repository:** https://github.com/reg-almonte/ai-data-analyst-agent
- **Live Demo:** https://ai-data-analyst-agent-opal.vercel.app
- **Portfolio Hub:** https://reg-almonte.github.io/

---

## Key Features

- **Zero-Cost In-Browser Compute:** Runs SQL on CSVs via **DuckDB-WASM** and Python (`pandas`, `numpy`, `matplotlib`) in a **Pyodide Web Worker**—keeping arbitrary code execution completely off the server.
- **Ephemeral Read-Only PostgreSQL Connector:** Supports Supabase Session/Transaction Pooler (`6543`/`5432`) and standard Postgres hosts over SSL. URIs stay in browser session memory only and are never persisted or logged.
- **Iterative 4-Step Gemini Flash Agent:** Plans tool calls (`run_sql`, `run_python`, `final`), inspects outputs/errors, self-corrects, and caps execution at 4 steps.
- **Hybrid Visualizations & Progressive Disclosure:** Theme-matched **Recharts** (`bar`, `line`, `area`, `scatter`, `pie`), `matplotlib` PNG fallback for statistical plots, sortable data preview table, collapsible **Schema Inspector**, and collapsed-by-default **SQL / Python / Agent Trace** accordions.
- **Cost & Rate Guardrails:** Per-IP daily request cap and automated monthly spend meter (~$9.00 shutoff) with graceful fallback to **BYOK** (Bring Your Own Gemini API Key, stored in `sessionStorage` only).

---

## Tech Stack

- **Framework:** Next.js 14 (App Router) + TypeScript
- **Styling & UI:** Tailwind CSS v3.4.x + shadcn/ui (Radix UI + `lucide-react`)
- **In-Browser Engines:** `@duckdb/duckdb-wasm`, Pyodide (`pandas`, `numpy`, `matplotlib`)
- **Database & LLM:** `pg` (read-only server route), `@google/genai` (Gemini Flash), `zod`
- **Charts:** `recharts` + `matplotlib` base64 PNG fallback
- **Hosting:** Vercel (Hobby / Free Tier)

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Add your GEMINI_API_KEY in .env.local (optional if using BYOK in the UI)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GROQ_API_KEY` | Optional | — | Hosted Groq free-tier API key (takes priority over Gemini when set). |
| `GROQ_MODEL` | Optional | Auto (`openai/gpt-oss-120b`) | Override Groq model ID (auto-discovers active chat models from `/openai/v1/models` when omitted). |
| `GEMINI_API_KEY` | Optional | — | Hosted Gemini Flash API key (fallback when `GROQ_API_KEY` is unset; if neither is set, app starts in BYOK-only mode). |
| `GEMINI_MODEL` | Optional | `gemini-2.0-flash` | Gemini Flash model ID. |
| `DAILY_IP_REQUEST_LIMIT` | Optional | `25` | Max hosted demo requests per IP per UTC day. |
| `MONTHLY_BUDGET_SHUTOFF_USD` | Optional | `9.00` | Estimated monthly Gemini USD cap before auto-switching to BYOK-only mode. |

---

## Security & Free-Tier Guardrails

1. **Read-Only SQL Validation (`src/lib/sql-guard.ts`):** Strips comments/literals, enforces `SELECT`/`WITH` only, blocks multi-statements and mutating keywords (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `GRANT`, `CREATE`, `COPY`, `PG_SLEEP`, etc.), and appends `LIMIT 1000` when unbounded.
2. **PostgreSQL Isolation (`src/lib/pg-client.ts`):** Every external DB query runs inside `BEGIN READ ONLY` with `SET LOCAL statement_timeout = '8000'` and immediately closes the ephemeral client.
3. **Self-Check Tests:** Run `node scripts/test-sql-guard.mjs` to verify read-only SQL guard assertions.
