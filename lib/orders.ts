import { z } from "zod";
import type { Database } from "./database.types";
export type Quote = Omit<
  Database["public"]["Tables"]["quotations"]["Row"],
  "author_id"
>;
export type Order = {
  id: string;
  incoming: boolean;
  status: string;
  created: string;
  report: string | null;
  description: string;
  reported: string;
  recovered: string | null;
  benefit: number | null;
  company: string;
  code: string;
  required: string;
  site: string;
  condition: string;
  quantity: number;
  deadline: string;
  urgency: string;
  message: string | null;
  available: number | null;
  on_hand: number | null;
  confirmed: string | null;
  counted: string | null;
  method: string | null;
  tracking: string | null;
  arrival: string | null;
  handover: string | null;
  quotes: Quote[];
  hold: {
    quantity: number;
    expires: string;
    status: string;
    created: string;
  } | null;
  events: { label: string; note: string | null; at: string }[];
};
export type Book = {
  now: string;
  orders: Order[];
  notifications: {
    id: string;
    request: string | null;
    message: string;
    created: string;
    read: boolean;
    incoming: boolean;
  }[];
};
const id = z.guid();
const date = z.iso
  .datetime({ local: true })
  .transform((value) =>
    new Date(value.endsWith("Z") ? value : value + "Z").toISOString(),
  );
const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/);
const hours = z.string().regex(/^\d{1,5}$/);
const note = z.string().trim().max(500);
const request = { request: id };
export const change = z.discriminatedUnion("action", [
  z.object({
    action: z.enum(["expire_quote", "cancel", "ready", "deliver", "receive"]),
    ...request,
  }),
  z.object({
    action: z.literal("confirm"),
    ...request,
    count: z.string().regex(/^\d+$/),
  }),
  z.object({ action: z.literal("reject"), ...request, note: note.min(1) }),
  z.object({
    action: z.literal("quote"),
    ...request,
    quote: id.optional(),
    quantity: z.string().regex(/^[1-9]\d*$/),
    price: money,
    charges: money,
    currency: z.string().regex(/^[A-Z]{3}$/),
    prep: hours,
    transit: hours.or(z.literal("")),
    hours,
    valid_until: date,
    note,
  }),
  z.object({
    action: z.literal("accept"),
    ...request,
    quote: id,
    validated: z.literal("on"),
  }),
  z.object({
    action: z.literal("revise"),
    ...request,
    quote: id,
    note: note.min(1),
  }),
  z.object({ action: z.literal("decline"), ...request, quote: id }),
  z.object({
    action: z.literal("dispatch"),
    ...request,
    method: note.min(1),
    tracking: note,
    arrival: date.or(z.literal("")),
    note,
  }),
  z.object({ action: z.literal("issue"), ...request, note: note.min(1) }),
  z.object({
    action: z.literal("recover"),
    ...request,
    usual: money.or(z.literal("")),
    extra: money.or(z.literal("")),
  }),
  z.object({ action: z.literal("mark"), notification: id }),
  z.object({ action: z.enum(["mark_all", "sweep"]) }),
]);
export const errors: Record<string, string> = {
  stock:
    "The listing is inactive or stock is insufficient. Check availability before retrying.",
  fit: "Technical suitability could not be established. Review specifications and authorized evidence.",
  stale: "The supplier must confirm the current physical count again.",
  changed:
    "Terms or status changed. Review the latest request before retrying.",
  invalid:
    "Check quantities, prices, times and required fields. Fulfilment must cover preparation and transit.",
  expired: "This reservation expired. Its stock was released.",
  quote_expired: "This quotation expired. The supplier can send fresh terms.",
  denied: "You cannot perform this action on that request.",
  failure: "Update failed. Refresh the request and retry.",
};
export function orderError(code: string, message: string) {
  if (
    code === "23505" ||
    [
      "Quotation changed",
      "Action unavailable",
      "No active hold",
      "Already recovered",
    ].includes(message)
  )
    return "changed";
  if (message === "Insufficient stock") return "stock";
  if (
    [
      "Check requirements",
      "Review required",
      "Application validation required",
      "Partition mismatch",
    ].includes(message)
  )
    return "fit";
  if (["Stock count changed", "Fresh confirmation required"].includes(message))
    return "stale";
  if (code === "42501" || message === "Access denied") return "denied";
  return code === "P0001" || code.startsWith("22") || code === "23514"
    ? "invalid"
    : "failure";
}
