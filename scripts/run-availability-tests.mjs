/**
 * Runs the database regression suites.
 *
 *   pnpm db:test
 *
 * The suites live in the database (tests.*) because the logic does, and testing
 * the real SQL against real Postgres is the only test worth having here. Each
 * runs inside a rolled-back subtransaction, so it is safe against a database
 * holding real orders.
 *
 * Exits non-zero if anything fails, so CI can use it.
 */

import postgres from "postgres";
import { loadEnv, checkDbUrl } from "./lib/env.mjs";

loadEnv();

const url = checkDbUrl(process.env.SUPABASE_DB_URL);

const sql = postgres(url, { prepare: false, onnotice: () => {} });

const SUITES = ["availability_suite", "invitations_suite"];

try {
  let total = 0;
  let failedTotal = 0;

  for (const suite of SUITES) {
    console.log(`\n${suite}`);
    const results = await sql.unsafe(`select * from tests.${suite}()`);
    for (const row of results) {
      console.log(`  ${row.passed ? "✓" : "✗"} ${row.case_name}`);
      if (!row.passed) console.log(`      ${row.detail}`);
    }
    total += results.length;
    failedTotal += results.filter((r) => !r.passed).length;
  }

  console.log(
    `\n${total - failedTotal}/${total} passed` +
      (failedTotal ? ` — ${failedTotal} FAILED` : ""),
  );

  if (failedTotal > 0) process.exitCode = 1;
} finally {
  await sql.end();
}
