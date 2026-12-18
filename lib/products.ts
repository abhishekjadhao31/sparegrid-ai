import { z } from "zod";
import { stockSchema } from "./operations";
export const categories = {
  Bearings: ["bore_mm", "outer_mm", "width_mm"],
  Filters: ["microns", "pressure_bar"],
  Belts: ["length_mm", "profile"],
  Seals: ["bore_mm", "outer_mm", "material"],
  Electrical: ["voltage_v", "current_a"],
  Hydraulic: ["pressure_bar", "flow_lpm"],
};
export type Category = keyof typeof categories;
const text = z.string().trim().min(1).max(120);
const evidence = z
  .union([z.literal(""), z.url({ protocol: /^https$/ }).max(1500)])
  .default("");
const definition = z.object({
  name: text,
  manufacturer: text,
  number: text,
  description: text.max(1500),
  category: z.enum(Object.keys(categories) as Category[]),
  photo: evidence,
  datasheet: evidence,
});
const stock = stockSchema
  .omit({ part_id: true, id: true, action: true })
  .extend({ currency: z.literal("EUR") });
export function parseRow(input: Record<string, unknown>, draft: boolean) {
  const product = definition.parse(input);
  const specifications: Record<string, string | number> = {};
  for (const key of categories[product.category]) {
    if (draft && !input[key]) continue;
    specifications[key] = ["material", "profile"].includes(key)
      ? text.max(100).parse(input[key])
      : z.coerce.number().positive().parse(input[key]);
  }
  return { product: { ...product, specifications }, stock: stock.parse(input) };
}
export type Submission = ReturnType<typeof parseRow> & {
  id: string;
  state: string;
  note: string;
  verification: string | null;
  review_reason: string | null;
  listed_at: string | null;
};
export type Review = Pick<Submission, "id" | "product" | "state"> & {
  company: string;
  business: string | null;
  reason: string | null;
  blocked: boolean;
  duplicate: string | null;
  history: { event: string; time: string; actor: string; note: string }[];
};
export const labels: Record<string, string> = {
  draft: "Draft",
  pending: "Review required",
  changes: "Changes requested",
  approved: "Administrator reviewed",
  rejected: "Rejected",
};
export const csvColumns =
  "name,manufacturer,number,category,description,on_hand,price,condition,fulfilment_hours";
