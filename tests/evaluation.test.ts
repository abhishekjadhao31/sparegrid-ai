import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readFileSync } from "node:fs";
import { migrate } from "../scripts/local-db.mjs";
import type { Part, Report } from "../lib/operations";
import { retrieve, assess, type Hit } from "../lib/search";
import { distance, score, type Offer } from "../lib/ranking";
const cases: [string, string[]][] = [
  ["LAB-B25", ["LAB-B25"]],
  ["DEMO Maker LAB-F10", ["LAB-F10"]],
  ["axis roller", ["LAB-B25"]],
  ["axis roler", ["LAB-B25"]],
  ["hydralic filter", ["LAB-F10"]],
  ["sealed bearing with 25 mm inner diameter", ["LAB-B25", "LAB-B27"]],
  ["hydraulic filter required for maintenance", ["LAB-F10"]],
  ["replacement air filter", ["LAB-F20"]],
];
test("synthetic catalogue evaluation and four exclusion labels", async () => {
  const db = new PGlite({ extensions: { pg_trgm } });
  try {
    await migrate(db);
    for (const file of ["demo", "evaluation"])
      await db.exec(readFileSync("supabase/" + file + ".sql", "utf8"));
    const parts = (
      await db.query<Part>(
        "select p.*,c.name category from parts p join part_categories c on p.category_id=c.id",
      )
    ).rows;
    const byCode = (code: string) => parts.find((p) => p.code === code)!;
    const source = byCode("LAB-B25");
    let precision = 0,
      recall = 0,
      rr = 0,
      elapsed = 0;
    for (const [q, expected] of cases) {
      const start = performance.now();
      const hits = (
        await db.query<{ hits: Hit[] }>("select catalogue($1::jsonb) hits", [
          JSON.stringify({ q, source: source.id }),
        ])
      ).rows[0].hits;
      // Omit pinned source identity to avoid leaking labels into text evaluation.
      const found = hits
        .flatMap((h) => {
          const p = parts.find((p) => p.id === h.id)!;
          const why = retrieve(p, h, q, "");
          return why.length ? [{ p, h, why }] : [];
        })
        .sort(relevance)
        .map((x) => x.p.code);
      elapsed += performance.now() - start;
      const n = found.slice(0, 5).filter((c) => expected.includes(c)).length;
      precision += n / 5;
      recall += n / expected.length;
      const rank = found.findIndex((c) => expected.includes(c));
      if (rank >= 0) rr += 1 / (1 + rank);
      if (q === "axis roller") expect(found[0]).toBe("LAB-B25");
    }
    const n = cases.length;
    console.log({
      queries: n,
      parts: parts.length,
      precision5: precision / n,
      recall5: recall / n,
      mrr: rr / n,
      meanMs: elapsed / n,
    });
    const r = { quantity: 1, deadline: "2099-01-01" } as Report;
    const h = { aliases: [], rules: null, fuzzy: 0, evidence: null, id: "" };
    expect(assess(byCode("LAB-B26"), h, source, r).tier).toBe(4);
    expect(assess(byCode("LAB-B27"), h, source, r).tier).toBe(3);
    for (const [available, lat] of [
      [0, 60],
      [1, 65],
    ]) {
      expect(
        score(
          { available } as Offer,
          r,
          distance(
            { latitude: 60, longitude: 25 },
            { latitude: lat, longitude: 25 },
          ),
          50,
          0,
          0,
        ),
      ).toBeNull();
    }
  } finally {
    await db.close();
  }
}, 30000);
import { relevance } from "../lib/search";
