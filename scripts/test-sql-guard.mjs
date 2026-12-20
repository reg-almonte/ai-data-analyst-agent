import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const guardPath = path.resolve("src/lib/sql-guard.ts");
const source = fs.readFileSync(guardPath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
vm.runInNewContext(compiled, { exports: mod.exports, module: mod });
const { validateReadOnlySql } = mod.exports;

// Valid read-only queries
assert.equal(validateReadOnlySql("SELECT * FROM ecommerce_sales").valid, true);
assert.match(
  validateReadOnlySql("SELECT * FROM ecommerce_sales").sql,
  /LIMIT 1000/i
);
assert.equal(
  validateReadOnlySql("WITH t AS (SELECT 1 AS a) SELECT * FROM t LIMIT 5").valid,
  true
);
// Keyword inside string literal should be allowed
assert.equal(
  validateReadOnlySql("SELECT * FROM orders WHERE status = 'DELETE'").valid,
  true
);

// Blocked queries
assert.equal(validateReadOnlySql("").valid, false);
assert.equal(validateReadOnlySql("DROP TABLE users").valid, false);
assert.equal(validateReadOnlySql("DELETE FROM users").valid, false);
assert.equal(validateReadOnlySql("SELECT 1; DROP TABLE users").valid, false);
assert.equal(
  validateReadOnlySql("/* comment */ INSERT INTO x VALUES (1)").valid,
  false
);
assert.equal(
  validateReadOnlySql("SELECT pg_sleep(10)").valid,
  false
);
assert.equal(
  validateReadOnlySql("SELECT * INTO new_table FROM orders").valid,
  false
);

console.log("PASS: sql-guard self-check (11 assertions)");
