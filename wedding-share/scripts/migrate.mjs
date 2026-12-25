import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const usable = /^postgres(ql)?:\/\//i.test(url);
if (!usable || files.length === 0) {
  // Netlify CLI local builds inject a masked secret, which cannot open Postgres.
  // Cloud builds receive the real URL and still run migrations.
  const netlifyBuild =
    Boolean(process.env.NETLIFY || process.env.NETLIFY_LOCAL || process.env.DEPLOY_ID) ||
    process.env.npm_lifecycle_event === "build";
  if (url !== "" && !usable && netlifyBuild) {
    console.log("migrate: DATABASE_URL is unavailable in this build environment");
    process.exit(0);
  }
  if (url !== "" && !usable) {
    console.error("migrate: DATABASE_URL is not a Postgres connection string");
    process.exit(1);
  }
  console.log("migrate: nothing to do");
  process.exit(0);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url });
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
