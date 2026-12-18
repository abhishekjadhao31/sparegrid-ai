import { z } from "zod";
import type { Database } from "./database.types";
type Row<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type Part = Row<"parts"> & { category: string };
export type Report = Row<"breakdowns">;
export type Stock = Row<"inventory">;
export type Data = {
  demo: boolean;
  as_of: string;
  sites: Row<"locations">[] | null;
  stock: Stock[] | null;
  reports: Report[] | null;
  parts: Part[] | null;
};
const text = z.string().trim().min(1).max(120);
const num = z.string().trim().min(1).pipe(z.coerce.number());
const amount = num.pipe(
  z.number().nonnegative().max(999999999999).multipleOf(0.01),
);
const base = { location_id: z.guid(), part_id: z.guid() };
const flag = z
  .enum(["on", "off"])
  .optional()
  .transform((v) => v === "on");
export const stockSchema = z.object({
  ...base,
  action: z.literal("stock"),
  id: z.guid().optional(),
  on_hand: num.pipe(z.int().min(0).max(2147483647)),
  price: amount,
  condition: z.enum(["new", "used", "refurbished"]),
  active: flag,
  surplus: flag,
  fulfilment_hours: num.pipe(z.int().min(1).max(8760)),
});
export const operation = z.discriminatedUnion("action", [
  stockSchema,
  z.object({
    action: z.literal("site"),
    name: text.max(100),
    latitude: num.pipe(z.number().min(-90).max(90)),
    longitude: num.pipe(z.number().min(-180).max(180)),
  }),
  z.object({ action: z.literal("confirm"), id: z.guid(), on_hand: num }),
  z.object({ action: z.literal("remove"), id: z.guid() }),
  z.object({
    ...base,
    action: z.literal("report"),
    machine: text,
    model: text,
    manufacturer: z.string().trim().max(120),
    part_number: z.string().trim().max(120),
    description: text.max(3000),
    quantity: num.pipe(z.int().positive().max(2147483647)),
    hourly_cost: amount,
    urgency: z.enum(["normal", "urgent", "critical"]),
    deadline: z.iso.datetime({ local: true }).transform((v) => v + "Z"),
    requirements: z
      .string()
      .max(4000)
      .transform((v, ctx) => {
        try {
          return z
            .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
            .parse(JSON.parse(v));
        } catch {
          ctx.addIssue({ code: "custom", message: "Invalid JSON" });
          return z.NEVER;
        }
      }),
  }),
]);
export function freshness(
  s: Pick<Stock, "last_confirmed_at" | "is_demo">,
  now = Date.now(),
) {
  const hours = Number(process.env.STOCK_FRESH_HOURS) || 24;
  if (
    s.last_confirmed_at &&
    Date.parse(s.last_confirmed_at) > now &&
    !s.is_demo
  )
    return "Invalid confirmation time";
  return s.is_demo
    ? "Synthetic demo"
    : !s.last_confirmed_at
      ? "Self-reported · unconfirmed"
      : now - Date.parse(s.last_confirmed_at) <= hours * 3600000
        ? "Recently supplier-confirmed"
        : "Stale confirmation";
}
