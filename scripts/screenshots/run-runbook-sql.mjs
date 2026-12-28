// Runs the ```sql blocks of a runbook, in order, against the throwaway local
// database (tandem job 19): the dry run executes exactly what the runbook
// says. Refuses any database URL that isn't on this machine.
//   node scripts/screenshots/run-runbook-sql.mjs docs/briefs/tyra-go-live-runbook.md
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const file = process.argv[2];
const dbUrl = process.env.LOCAL_DB_URL;
if (!file || !dbUrl) throw new Error("Usage: LOCAL_DB_URL=… node run-runbook-sql.mjs <runbook.md>");
if (!["127.0.0.1", "localhost"].includes(new URL(dbUrl).hostname)) throw new Error("Refusing to run against anything but the local stack.");

const blocks = [...readFileSync(file, "utf8").replace(/\r\n/g, "\n").matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
if (!blocks.length) throw new Error(`No sql blocks in ${file}`);
for (const [index, sql] of blocks.entries()) {
  const title = sql.split("\n")[0];
  console.log(`\n== block ${index + 1}: ${title}`);
  const out = execFileSync("psql", [dbUrl, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-c", sql], { encoding: "utf8" });
  console.log(out.trim() || "(done)");
}
console.log(`\nRan ${blocks.length} blocks from ${file}.`);
