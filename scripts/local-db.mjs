import { readFileSync, readdirSync } from "node:fs";
export async function migrate(db) {
  const exec = (sql) => db.exec(sql);
  await exec(readFileSync("scripts/test-auth.sql", "utf8"));
  for (const file of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await exec(readFileSync("supabase/migrations/" + file, "utf8"));
}
