import Papa from "papaparse";
import { stockSchema, type Data } from "./operations";
const columns =
  "code,site,on_hand,price,condition,fulfilment_hours,surplus,active";
export function template(data: Data) {
  return Papa.unparse(
    [
      columns.split(","),
      [
        data.parts?.[0].code ?? "CODE",
        data.sites?.find((l) => l.latitude !== null)?.name ?? "SITE",
        "1",
        "10.00",
        "new",
        "4",
        "off",
        "off",
      ],
    ],
    { escapeFormulae: true },
  );
}
export function preview(csv: string, data: Data) {
  const result = Papa.parse<Record<string, string>>(csv.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  const errors = result.errors.map(
    (e) => "Row " + ((e.row ?? 0) + 2) + " " + e.message,
  );
  if (
    result.meta.fields?.join(",") !== columns ||
    result.data.length < 1 ||
    result.data.length > 100
  )
    errors.push("Use the template headers and 1–100 rows.");
  const key = (part: string, site: string, c: string) =>
    [part, site, c].join("/");
  const seen = new Set(
    data.stock?.map((s) => key(s.part_id, s.location_id, s.condition)),
  );
  const rows = result.data.slice(0, 100).flatMap((row, i) => {
    const part = data.parts?.find((p) => p.code === row.code);
    const site = data.sites?.find(
      (l) => l.name === row.site && l.latitude !== null,
    );
    const parsed = stockSchema.safeParse({
      ...row,
      action: "stock",
      part_id: part?.id,
      location_id: site?.id,
    });
    if (!parsed.success) {
      errors.push(
        "Row " +
          (i + 2) +
          " invalid " +
          parsed.error.issues.map((x) => x.path.join(".")).join(", "),
      );
      return [];
    }
    const s = parsed.data;
    const k = key(s.part_id, s.location_id, s.condition);
    if (seen.has(k)) errors.push("Row " + (i + 2) + " duplicate listing");
    seen.add(k);
    return [s];
  });
  return { rows, errors };
}
