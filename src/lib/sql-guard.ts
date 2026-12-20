const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "GRANT",
  "REVOKE",
  "CREATE",
  "COPY",
  "CALL",
  "DO",
  "EXECUTE",
  "SET",
  "VACUUM",
  "LOCK",
  "MERGE",
  "INTO",
  "PG_SLEEP",
  "PG_TERMINATE_BACKEND",
  "PG_CANCEL_BACKEND",
];

const FORBIDDEN_REGEX = new RegExp(
  `\\b(${FORBIDDEN_KEYWORDS.join("|")})\\b`,
  "i"
);

export const MAX_QUERY_ROWS = 1000;

function stripCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:""|[^"])*"/g, '""');
}

export interface SqlValidationResult {
  valid: boolean;
  sql?: string;
  error?: string;
}

export function validateReadOnlySql(rawSql: string): SqlValidationResult {
  const trimmed = rawSql.trim().replace(/;+\s*$/, "");
  if (!trimmed) {
    return { valid: false, error: "SQL query cannot be empty." };
  }

  const sanitized = stripCommentsAndStrings(trimmed);

  // Block multi-statement queries
  if (sanitized.includes(";")) {
    return {
      valid: false,
      error: "Multiple SQL statements are not allowed.",
    };
  }

  // Must start with SELECT or WITH (CTE)
  if (!/^\s*(SELECT|WITH)\b/i.test(sanitized)) {
    return {
      valid: false,
      error: "Only read-only SELECT or WITH queries are permitted.",
    };
  }

  const match = sanitized.match(FORBIDDEN_REGEX);
  if (match) {
    return {
      valid: false,
      error: `Forbidden SQL keyword detected: ${match[1].toUpperCase()}. Only read-only queries are allowed.`,
    };
  }

  // Enforce row cap if query does not already specify LIMIT
  const hasLimit = /\bLIMIT\s+\d+\b/i.test(sanitized);
  const finalSql = hasLimit
    ? trimmed
    : `SELECT * FROM (${trimmed}) AS _limited LIMIT ${MAX_QUERY_ROWS}`;

  return { valid: true, sql: finalSql };
}
