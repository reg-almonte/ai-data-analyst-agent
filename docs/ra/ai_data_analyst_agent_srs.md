# Software Requirements & Technical Specification (SRS)
## Project: AI Data Analyst Agent (Portfolio Idea-1)

---

## 1. Project Overview & Goals
The **AI Data Analyst Agent** is a lightweight, portfolio-ready web application deployed on free-tier hosting (**Vercel**). It enables users to analyze structured data using plain-English questions—generating and executing real SQL queries, Python statistical analysis, and interactive visualizations via an iterative AI agent loop.

### Core Showcase Objectives
- **Agentic Orchestration:** Demonstrates multi-step planning, tool calling, self-correction, and result verification (`plan → query/code → inspect → re-analyze → answer`).
- **Dual-Track Data Analysis:** Supports both zero-friction CSV exploration (in-browser) and live external PostgreSQL databases (e.g., Supabase).
- **Zero-Cost, Safe Compute:** Runs arbitrary SQL (on CSVs) and Python code entirely client-side via WebAssembly (`DuckDB-WASM` + `Pyodide`), keeping the Vercel serverless tier safe and free.
- **Production Discipline:** Enforces read-only DB guardrails, cost/rate caps protecting a $10/month Google Cloud credit budget, and clean UI progressive disclosure.

---

## 2. Locked-In Tech Stack & Hosting
| Layer | Technology / Choice | Rationale |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + TypeScript | Seamless Vercel deployment, API routes for Gemini & Postgres. |
| **Styling & UI** | **Tailwind CSS v3.4.x** + **shadcn/ui** | Matches established UI governance rules; Radix primitives + `lucide-react`. |
| **Client-Side SQL** | `DuckDB-WASM` | Runs real SQL directly in the browser on uploaded/sample CSVs ($0 server cost). |
| **Client-Side Python** | `Pyodide` (`pandas`, `numpy`, `matplotlib`) | Runs real Python transforms/stats safely in-browser with zero server sandbox risk. |
| **Live External DB** | PostgreSQL (`pg` driver over HTTPS API route) | Supports Supabase Session/Transaction Pooler (`6543`/`5432`) and other Postgres hosts. |
| **LLM Provider** | Google Gemini API (Flash-tier default) | Powered by $10/month Google Cloud promotional credits + optional BYOK. |
| **Charts** | `Recharts` (default) + `matplotlib` PNG (fallback) | Theme-matched interactive charts; static PNGs for complex statistical plots. |
| **Hosting** | Vercel (Hobby / Free Tier) | Single deployable app; zero separate Python backend required. |

---

## 3. System Architecture & Agent Flow

```
User Question (Plain English)
  ↓
Next.js API Route (/api/agent) [Rate Limit + Budget Guardrail + BYOK Check]
  ↓
Agent Orchestrator (Gemini Flash, max 4 steps)
  ├── Tool 1: run_sql
  │     ├── If CSV/Sample → Executed in browser via DuckDB-WASM
  │     └── If Live Postgres → Executed server-side (Read-Only + timeout)
  ├── Tool 2: run_python
  │     └── Executed in browser via Pyodide (pandas / numpy / matplotlib)
  └── Tool 3: render_chart
        └── Returns structured JSON spec for Recharts (or PNG from Pyodide)
  ↓
Interpret Results & Verify Numbers (may loop back up to 4 steps)
  ↓
Streamed/Structured Response → Plain-English Answer + Visualization + Collapsed Trace
```

---

## 4. Functional Requirements

### FR-1: Data Input & Sample Datasets
- **Pre-Loaded Sample Datasets:** Ship with 2–3 curated CSV datasets (e.g., *E-Commerce Sales*, *SaaS Metrics*) pre-loaded on first visit, accompanied by 3–4 clickable starter questions so visitors can test immediately.
- **CSV Upload:** Allow drag-and-drop CSV upload loaded directly into `DuckDB-WASM` in the browser (never persisted to the server).
- **Live PostgreSQL Connection (Supabase & Others):**
  - Accept standard PostgreSQL connection URIs (including **Supabase Session/Transaction Pooler** ports `6543` and `5432`).
  - Enable **SSL** by default.
  - Provide a **"Test Connection & Load Schema"** button that validates connectivity and returns discovered tables, columns, and types before chatting begins.

### FR-2: Agent Orchestration & Tool Execution
- **Iterative Loop:** Agent plans steps, invokes tools (`run_sql`, `run_python`, `render_chart`), inspects output/errors, and may re-query or re-run code to fix mistakes or dig deeper.
- **Step Cap:** Hard limit of **4 agent steps** per user question to prevent runaway loops and control token spend.
- **Dual-Mode Execution:**
  - `CSV` / `Sample`: SQL runs in `DuckDB-WASM`; Python runs in `Pyodide`.
  - `PostgreSQL`: SQL runs via Next.js server route with read-only validation; resulting row sets can be handed off to `Pyodide` for statistical analysis.

### FR-3: Visualizations & Tables
- **Default (`Recharts`):** The agent emits a typed JSON chart spec (`bar`, `line`, `area`, `scatter`, `pie`) + tabular data rendered with interactive tooltips matched to light/dark mode.
- **Fallback (`Pyodide` `matplotlib`):** Used only for specialized statistical plots (e.g., heatmaps, boxplots, correlation matrices), returned as base64 PNGs.
- **Tabular View:** Results always include a sortable/scrollable data preview table alongside charts.

### FR-4: Hybrid LLM Access & Cost Monitoring
- **Default Demo Mode:** Uses the host's Gemini API key (Flash-tier model) funded by **$10/month Google Cloud promotional credits**.
- **BYOK (Bring Your Own Key):** Optional settings drawer/modal allowing users to paste their own Gemini API key (kept strictly in browser memory/sessionStorage, passed per request).
- **Cost & Rate Guardrails:**
  - **Per-IP daily request cap** on the hosted demo key.
  - **Token & estimated cost meter** tracking cumulative monthly spend.
  - **Automated Safety Shutoff:** When estimated monthly spend approaches **~$9.00**, automatically disable the hosted demo key and switch the app gracefully to **BYOK-only mode** with a clear banner message.

### FR-5: UI Layout & Progressive Disclosure
Follows the **Two-Pane Split Workspace** design and clean UI governance rules (Hierarchy, Progressive Disclosure, Consistency, Contrast, Accessibility WCAG 2.2 AA, Proximity, Alignment):
- **Main Pane (Chat & Output):**
  - Clean analyst thread displaying the plain-English answer, interactive chart/table, and follow-up suggestions.
  - **Collapsed-by-Default Accordions:** Expandable pills for:
    1. Generated **SQL Query** (with copy button)
    2. Generated **Python Code** (with copy button)
    3. **Agent Step Trace** (step-by-step tool calls & timing)
- **Side Drawer (Collapsible Schema Inspector):**
  - Lists active data source tables/CSVs, column names, data types, row counts, and a sample row preview.
- **Async States:** Explicit `Skeleton` loading states (including WASM initialization progress on first load), helpful empty states, and actionable inline error messages.

---

## 5. Non-Functional & Security Requirements

### NFR-1: External Database Security (Critical)
- **Ephemeral Credentials:** User PostgreSQL connection strings are **never** written to disk, logs, or any database. They live in browser session memory only and are transmitted over HTTPS per request.
- **Read-Only Enforcement:**
  - Reject any SQL statement containing mutating keywords/commands (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `GRANT`, `CREATE`, `COPY`).
  - Wrap every executed query in a read-only transaction (`BEGIN READ ONLY; ... COMMIT;`).
  - Enforce a strict **`statement_timeout`** (5–10 seconds) and row limit (e.g., `LIMIT 1000` if unbounded) to protect both the user's database and Vercel serverless timeouts.

### NFR-2: Sandboxed Code Execution
- All AI-generated Python executes strictly inside the user's browser sandbox via **Pyodide WebAssembly**. No user-facing Python code ever executes on the Vercel server.

### NFR-3: Performance & UX
- Lazy-load `Pyodide` and `DuckDB-WASM` assets with clear loading indicators and rely on browser caching so subsequent visits load quickly.
- Keep all React components modular (under ~150 lines where practical) using `cn()` and shadcn/ui design tokens.

### NFR-4: Accessibility & Stack Compliance
- Tailwind CSS **v3** only (`tailwind.config.ts`, `tailwindcss-animate`); no Tailwind v4 syntax.
- Minimum 4.5:1 contrast ratio, 24×24px minimum touch targets, `aria-label` on icon-only controls, and keyboard-accessible accordions/drawers.

---

## 6. Suggested Implementation Milestones

1. **Milestone 1 — Foundation & UI Shell:**
   - Initialize Next.js (App Router) + TypeScript + Tailwind CSS v3 + shadcn/ui.
   - Build the two-pane split workspace, Schema Inspector drawer, collapsed SQL/Python/Trace accordions, and starter sample dataset selector.
2. **Milestone 2 — In-Browser Engine (`DuckDB-WASM` + `Pyodide`):**
   - Wire CSV upload + curated samples into `DuckDB-WASM`.
   - Wire `Pyodide` worker (`pandas`/`numpy`/`matplotlib`) for stats and PNG fallback.
   - Build `Recharts` renderer from structured JSON chart specs.
3. **Milestone 3 — Live PostgreSQL Connector (Supabase Ready):**
   - Implement `/api/db/test` and `/api/db/query` with SSL, pooler URI support, read-only SQL validator, `BEGIN READ ONLY`, and `statement_timeout`.
4. **Milestone 4 — Gemini Agent Loop, Cost Guardrails & Vercel Deploy:**
   - Implement `/api/agent` (Gemini Flash, max 4-step tool-calling loop, BYOK override).
   - Add per-IP rate limiting, token/cost logging, and the ~$9/month safety shutoff banner.
   - Deploy to Vercel and link from your portfolio site.