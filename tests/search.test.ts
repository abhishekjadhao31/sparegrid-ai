import { expect, test } from "vitest";
import { assess, retrieve } from "../lib/search";
import type { Part, Report } from "../lib/operations";
const p = {
  id: "a",
  category: "Bearings",
  name: "Bearing",
  code: "A-1",
  manufacturer: "Maker",
  manufacturer_number: "A/1",
  specifications: { bore_mm: 25, outer_mm: 45, width_mm: 12 },
} as unknown as Part;
const h = {
    id: "a",
    aliases: ["shaft roller"],
    fuzzy: 0,
    rules: null,
    evidence: null,
  },
  r = {} as unknown as Report;
test("catalogue, MPN, alias and typo evidence", () => {
  expect(retrieve(p, h, " maker A/1 ", "b")).toContain(
    "Manufacturer part number",
  );
  expect(retrieve(p, h, "A1", "b")).toEqual([]);
  expect(retrieve(p, h, "SHAFT roller", "b")).toContain("Catalogue alias");
  expect(retrieve(p, { ...h, fuzzy: 0.6 }, "bearng", "b")[0]).toMatch(
    /Trigram/,
  );
});
test("all technical tiers and hard overrides", () => {
  const alt = { ...p, id: "b" };
  expect(assess(p, h, p, r).tier).toBe(0);
  expect(assess(alt, { ...h, evidence: "test fixture" }, p, r).tier).toBe(1);
  expect(assess(alt, h, p, r).tier).toBe(2);
  expect(assess({ ...alt, specifications: {} }, h, p, r).tier).toBe(3);
  expect(
    assess(p, h, p, { requirements: { bore_mm: 28 } } as unknown as Report)
      .tier,
  ).toBe(4);
});
import { distance, score, type Offer } from "../lib/ranking";
test("Haversine and eligibility precede deterministic ranking", () => {
  const km = distance(
    { latitude: 0, longitude: 0 },
    { latitude: 0, longitude: 1 },
  );
  expect(km).toBeCloseTo(111.195, 2);
  const offer = {
    available: 2,
    price: 20,
    fulfilment_hours: 2,
    currency: "EUR",
  } as Offer;
  const report = { quantity: 2, deadline: "2030-01-01" } as Report;
  const run = (radius: number, tier: number, available = 2) =>
    score({ ...offer, available }, report, km, radius, tier, 0);
  expect(run(100, 0)).toBeNull();
  expect(run(250, 0, 1)).toBeNull();
  expect(run(250, 4)).toBeNull();
  expect(run(250, 0)?.total).toBeGreaterThan(0);
  expect(run(250, 0)).toEqual(run(250, 0));
});
import { estimate } from "../lib/impact";
test("net benefit includes sourcing premium and may be negative", () => {
  expect(estimate(100, 8, 2, 50)).toEqual({
    conventional: 800,
    alternative: 200,
    saved: 6,
    net: 550,
  });
  expect(estimate(10, 2, 3, 5)?.net).toBe(-15);
  expect(estimate(10, -2, 0, 0)).toBeNull();
});
import { cosine, semantic } from "../lib/semantic";
test("cosine math and provider failure remain distinct", async () => {
  expect(cosine([1, 0], [0, 1])).toBe(0);
  expect(cosine([1, 1], [1, 1])).toBe(1);
  expect(
    await semantic("bearing", [p], async () => {
      throw Error("Offline");
    }),
  ).toBeNull();
  expect(
    await semantic("bearing", [p], async () => ({ model: "wrong", data: [] })),
  ).toBeNull();
  expect(retrieve(p, h, "A-1", "b")).toEqual(["Catalogue code"]);
});
import { preview, template } from "../lib/csv";
import type { Data } from "../lib/operations";
test("CSV template, invalid numbers and duplicate keys", () => {
  const data = {
    parts: [{ code: "ABC", id: crypto.randomUUID() }],
    sites: [{ id: crypto.randomUUID(), name: "Dock", latitude: 60 }],
  } as unknown as Data;
  const csv = template(data);
  expect(preview(csv, data).errors).toEqual([]);
  expect(preview(csv.replace(",1,", ",-1,"), data).errors[0]).toContain(
    "on_hand",
  );
  expect(preview(csv + "\r\n" + csv.split("\n")[1], data).errors[0]).toContain(
    "duplicate",
  );
});
import { freshness } from "../lib/operations";
test("presence, confirmation and synthetic stock are distinct", () => {
  const s = { is_demo: false, last_confirmed_at: null };
  expect(freshness(s)).toContain("unconfirmed");
  const confirmed = { ...s, last_confirmed_at: "2026-01-01T00:00:00Z" };
  expect(freshness(confirmed, Date.parse("2026-01-01T00:00:00Z"))).toContain(
    "Recently",
  );
  expect(freshness(confirmed, Date.parse("2027-01-01T00:00:00Z"))).toContain(
    "Stale",
  );
  expect(freshness({ ...confirmed, is_demo: true })).toContain("Synthetic");
});

test("normalized manufacturer numbers aid retrieval without changing engineering checks", () => {
  const listed = { ...p, manufacturer_number: "TST-782" };
  expect(retrieve(listed, h, "tst 782", "")).toContain(
    "Manufacturer part number",
  );
  expect(
    assess(listed, h, listed, {
      requirements: { bore_mm: 30 },
    } as unknown as Report).tier,
  ).toBe(4);
});
