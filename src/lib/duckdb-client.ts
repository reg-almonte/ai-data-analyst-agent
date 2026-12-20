import type * as DuckDB from "@duckdb/duckdb-wasm";
import { validateReadOnlySql } from "./sql-guard";
import type { QueryResult, TableSchema } from "./types";

const MAX_ROWS = 1000;

let dbPromise: Promise<DuckDB.AsyncDuckDB> | null = null;

function sanitizeIdentifier(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/\.csv$/i, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!cleaned) return "uploaded_data";
  return /^[0-9]/.test(cleaned) ? `t_${cleaned}` : cleaned;
}

function normalizeValue(val: unknown): unknown {
  if (typeof val === "bigint") {
    return val <= Number.MAX_SAFE_INTEGER && val >= Number.MIN_SAFE_INTEGER
      ? Number(val)
      : val.toString();
  }
  if (val instanceof Date) return val.toISOString();
  return val;
}

async function getDuckDb(): Promise<DuckDB.AsyncDuckDB> {
  if (typeof window === "undefined") {
    throw new Error("DuckDB-WASM can only run in the browser.");
  }
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const duckdb = await import("@duckdb/duckdb-wasm");
    const bundles = duckdb.getJsDelivrBundles();
    const bundle = await duckdb.selectBundle(bundles);
    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker}");`], {
        type: "text/javascript",
      })
    );
    const worker = new Worker(workerUrl);
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(workerUrl);
    return db;
  })();

  return dbPromise;
}

export async function loadCsvIntoDuckDb(
  rawTableName: string,
  csvText: string
): Promise<TableSchema> {
  const tableName = sanitizeIdentifier(rawTableName);
  const db = await getDuckDb();
  const conn = await db.connect();

  try {
    const fileName = `${tableName}.csv`;
    await db.registerFileText(fileName, csvText);
    await conn.query(`DROP TABLE IF EXISTS "${tableName}"`);
    await conn.query(
      `CREATE TABLE "${tableName}" AS SELECT * FROM read_csv_auto('${fileName}', header=true)`
    );
    return await inspectDuckDbTable(conn, tableName);
  } finally {
    await conn.close();
  }
}

async function inspectDuckDbTable(
  conn: DuckDB.AsyncDuckDBConnection,
  tableName: string
): Promise<TableSchema> {
  const descRes = await conn.query(`DESCRIBE "${tableName}"`);
  const descRows = descRes.toArray().map((r) => r.toJSON());
  const columns = descRows.map((r) => ({
    name: String(r.column_name),
    type: String(r.column_type),
  }));

  const countRes = await conn.query(
    `SELECT COUNT(*)::BIGINT AS cnt FROM "${tableName}"`
  );
  const rowCount = Number(countRes.toArray()[0]?.toJSON().cnt ?? 0);

  const sampleRes = await conn.query(`SELECT * FROM "${tableName}" LIMIT 5`);
  const sampleRows = sampleRes.toArray().map((row) => {
    const obj = row.toJSON();
    const normalized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      normalized[k] = normalizeValue(v);
    }
    return normalized;
  });

  return { name: tableName, columns, rowCount, sampleRows };
}

export async function runDuckDbQuery(sql: string): Promise<QueryResult> {
  const check = validateReadOnlySql(sql);
  if (!check.valid || !check.sql) {
    throw new Error(check.error || "Only read-only SQL queries are allowed.");
  }

  const start = performance.now();
  const db = await getDuckDb();
  const conn = await db.connect();

  try {
    const res = await conn.query(check.sql);
    const rawRows = res.toArray();
    const truncated = rawRows.length > MAX_ROWS;
    const sliced = truncated ? rawRows.slice(0, MAX_ROWS) : rawRows;

    const columns = res.schema.fields.map((f) => f.name);
    const rows = sliced.map((row) => {
      const obj = row.toJSON();
      const out: Record<string, unknown> = {};
      for (const col of columns) {
        out[col] = normalizeValue(obj[col]);
      }
      return out;
    });

    return {
      columns,
      rows,
      rowCount: rows.length,
      truncated,
      executionMs: Math.round(performance.now() - start),
    };
  } finally {
    await conn.close();
  }
}
