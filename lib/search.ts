import type { Part, Report } from "./operations";
export type Hit = {
  id: string;
  aliases: string[];
  fuzzy: number;
  rules: { required?: string[] }[] | null;
  evidence: string | null;
};
export const normalize = (s: string) =>
  s.trim().toLowerCase().replace(/\s+/g, " ");
const keys: Record<string, string[]> = {
  bearings: ["bore_mm", "outer_mm", "width_mm"],
  filters: ["microns", "pressure_bar"],
  belts: ["length_mm", "profile"],
  seals: ["bore_mm", "outer_mm", "material"],
  electrical: ["voltage_v", "current_a"],
  hydraulic: ["pressure_bar", "flow_lpm"],
};
export function retrieve(p: Part, h: Hit, q: string, source: string) {
  const n = normalize(q);
  const why: string[] = [];
  const identity = (v: string) => normalize(v).replace(/[\s_-]/g, "");
  if (p.id === source) why.push("Requested catalogue ID");
  if (n === normalize(p.code)) why.push("Catalogue code");
  if (
    p.manufacturer_number &&
    [
      p.manufacturer_number,
      [p.manufacturer, p.manufacturer_number].join(" "),
    ].some(
      (v) =>
        normalize(v) === n || (!!identity(n) && identity(v) === identity(n)),
    )
  )
    why.push("Manufacturer part number");
  if (h.aliases.some((a) => normalize(a) === n)) why.push("Catalogue alias");
  const bore = n.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:bore|inner diameter)/);
  if (bore && Number(bore[1]) === Object(p.specifications).bore_mm)
    why.push("Dimension term");
  if (h.fuzzy >= 0.3) why.push("Trigram " + h.fuzzy.toFixed(2));
  if (
    normalize([p.name, p.description].join(" "))
      .split(/\s+/)
      .some((t) => t.length > 3 && n.split(/\s+/).includes(t))
  )
    why.push("Name term");
  return why;
}
export const classes = [
  "Exact catalogue match",
  "Engineering-approved alternative",
  "Potential candidate · engineering review required",
  "Insufficient technical information",
  "Incompatible",
];
export function assess(p: Part, h: Hit, source: Part, r: Report) {
  const expected = {
    ...Object(source.specifications),
    ...Object(r.requirements),
  } as Record<string, unknown>;
  const actual = p.specifications as Record<string, unknown>;
  const conflicts: string[] = [],
    missing: string[] = [],
    matched: string[] = [];
  const category = normalize(source.category).replace(/^demo /, "");
  const required = [
    ...(keys[category] ?? []),
    ...(h.rules ?? []).flatMap((rule) =>
      Array.isArray(rule.required) ? rule.required : [],
    ),
  ];
  if (source.category_id !== p.category_id) conflicts.push("category");
  {
    for (const [label, a, b] of [
      ["manufacturer", r.manufacturer, source.manufacturer],
      ["manufacturer number", r.part_number, source.manufacturer_number],
    ] as const) {
      if (a && (!b || normalize(a) !== normalize(b)))
        missing.push(label + " needs reconciliation");
    }
  }
  for (const k of new Set([...Object.keys(expected), ...required])) {
    const a = expected[k],
      b = actual[k];
    const valid = (x: unknown) =>
      x !== null &&
      x !== undefined &&
      typeof x !== "object" &&
      String(x).trim() !== "" &&
      (!/_(mm|bar|v|a|kw|lpm)$|^microns$/.test(k) ||
        (typeof x === "number" && x > 0));
    if (!valid(a) || !valid(b)) missing.push(k);
    else if (a !== b) conflicts.push(k + " expected " + a + ", found " + b);
    else matched.push(k);
  }
  if (!matched.length && !conflicts.length)
    missing.push("comparable specifications");
  const tier = conflicts.length
    ? 4
    : missing.length
      ? 3
      : p.id === source.id
        ? 0
        : h.evidence
          ? 1
          : 2;
  return { tier, label: classes[tier], conflicts, matched, missing };
}

type Candidate = { p: Part; h: Hit; why: string[] };
export function relevance(a: Candidate, b: Candidate) {
  function value(x: Candidate) {
    const exact = x.why.some((reason) =>
      [
        "Manufacturer part number",
        "Catalogue code",
        "Catalogue alias",
      ].includes(reason),
    );
    return (
      (exact ? 10 : 0) + (x.why.includes("Dimension term") ? 1 : 0) + x.h.fuzzy
    );
  }
  return value(b) - value(a) || a.p.code.localeCompare(b.p.code);
}
