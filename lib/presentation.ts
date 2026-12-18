import type { Part, Data, Report } from "./operations";
export const display = (p: Part) =>
  p.is_demo
    ? p.name.replace(/^demo\s+/i, "").replace(/^./, (c) => c.toUpperCase())
    : p.name;
export function partLabel(part?: Part) {
  if (!part) return "Part unavailable";
  const number =
    part.manufacturer_number ||
    (/^SG-[a-f0-9]{8,}$/i.test(part.code) ? "" : part.code);
  return [number, display(part)].filter(Boolean).join(" · ");
}

// Build a display copy only. RPC records and action identifiers stay intact.
export function presentBook(book: import("./orders").Book, parts: Part[]) {
  const names = new Map(parts.map((p) => [p.code, partLabel(p)]));
  const label = (code: string) =>
    names.get(code) ??
    (/^SG-[a-f0-9]{8,}$/i.test(code) ? "Part unavailable" : code);
  return {
    ...book,
    orders: book.orders.map((order) => ({
      ...order,
      code: label(order.code),
      required: label(order.required),
    })),
    notifications: book.notifications.map((n) => ({
      ...n,
      message: n.message.replace(
        / · ([^·]+)$/,
        (_, code) => " · " + label(code),
      ),
    })),
  };
}

export const money = (n: number, c = "EUR") =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: c }).format(n);
const units: Record<string, string> = {
  mm: "mm",
  bar: "bar",
  v: "V",
  a: "A",
  kw: "kW",
  lpm: "L/min",
};
export const unit = (s: string) =>
  s
    .replace(/_(mm|bar|v|a|kw|lpm)$/, (_, u: string) => " (" + units[u] + ")")
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
export const base = (supplier: boolean) =>
  supplier ? "/supplier/inventory" : "/factory/recovery";
export const url = (supplier: boolean, tab: string) =>
  tab === "overview"
    ? supplier
      ? "/supplier"
      : "/factory"
    : base(supplier) + "?tab=" + tab;
export const ongoing = (s: string) =>
  !["cancelled", "expired", "closed", "completed", "rejected"].includes(s);

// Keep warehouse stock and unrelated catalogue records out of client table props.
export function tableData(data: Data, reports: Report[]) {
  const ids = new Set(reports.map((r) => r.part_id));
  return {
    as_of: data.as_of,
    sites: data.sites?.map(({ id, name }) => ({ id, name })),
    parts: data.parts
      ?.filter((p) => ids.has(p.id))
      .map((p) => ({ id: p.id, code: p.code, label: partLabel(p) })),
  };
}
