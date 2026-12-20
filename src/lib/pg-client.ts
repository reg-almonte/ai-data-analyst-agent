import { Client } from "pg";
import { MAX_QUERY_ROWS, validateReadOnlySql } from "./sql-guard";
import type { QueryResult, TableSchema } from "./types";

const CONNECT_TIMEOUT_MS = 6000;
const STATEMENT_TIMEOUT_MS = 8000;

export function isValidPostgresUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
  } catch {
    return false;
  }
}

function createEphemeralClient(connectionString: string): Client {
  const parsed = new URL(connectionString);
  const isLocal =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

  return new Client({
    connectionString,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: STATEMENT_TIMEOUT_MS + 1000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });
}

export async function introspectPostgresSchema(
  connectionString: string
): Promise<TableSchema[]> {
  const client = createEphemeralClient(connectionString);
  await client.connect();

  try {
    await client.query("BEGIN READ ONLY");
    await client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}'`);

    const tablesRes = await client.query<{
      table_schema: string;
      table_name: string;
    }>(`
      SELECT table_schema, table_name
      FROM information_schema.tables
      WHERE table_type = 'BASE TABLE'
        AND table_schema NOT IN ('pg_catalog', 'information_schema')
      ORDER BY table_schema, table_name
      LIMIT 15
    `);

    const schemas: TableSchema[] = [];

    for (const row of tablesRes.rows) {
      const qualifiedName =
        row.table_schema === "public"
          ? row.table_name
          : `${row.table_schema}.${row.table_name}`;

      const colsRes = await client.query<{
        column_name: string;
        data_type: string;
      }>(
        `
        SELECT column_name, data_type
        FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2
        ORDER BY ordinal_position
        `,
        [row.table_schema, row.table_name]
      );

      const safeSchema = `"${row.table_schema.replace(/"/g, '""')}"`;
      const safeTable = `"${row.table_name.replace(/"/g, '""')}"`;

      let rowCount = 0;
      let sampleRows: Record<string, unknown>[] = [];
      try {
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM ${safeSchema}.${safeTable}`
        );
        rowCount = Number(countRes.rows[0]?.cnt ?? 0);

        const sampleRes = await client.query(
          `SELECT * FROM ${safeSchema}.${safeTable} LIMIT 5`
        );
        sampleRows = sampleRes.rows;
      } catch {
        // Table may have restricted permissions; keep columns metadata
      }

      schemas.push({
        name: qualifiedName,
        columns: colsRes.rows.map((c) => ({
          name: c.column_name,
          type: c.data_type,
        })),
        rowCount,
        sampleRows,
      });
    }

    await client.query("COMMIT");
    return schemas;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

export async function runReadOnlyPostgresQuery(
  connectionString: string,
  rawSql: string
): Promise<QueryResult> {
  const check = validateReadOnlySql(rawSql);
  if (!check.valid || !check.sql) {
    throw new Error(check.error || "Invalid SQL query.");
  }

  const start = Date.now();
  const client = createEphemeralClient(connectionString);
  await client.connect();

  try {
    await client.query("BEGIN READ ONLY");
    await client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}'`);

    const result = await client.query(check.sql);
    await client.query("COMMIT");

    const columns = result.fields.map((f) => f.name);
    const rows = result.rows.slice(0, MAX_QUERY_ROWS);

    return {
      columns,
      rows,
      rowCount: rows.length,
      truncated: result.rows.length >= MAX_QUERY_ROWS,
      executionMs: Date.now() - start,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}
