import { z } from "zod";
export const schema = z.object({
  part: z.string().trim().max(60, "Use at most 60 characters."),
});
export const leads = [
  {
    part: "6205-2RS",
    name: "Ball bearing",
    source: "Harbor Works · Factory",
    km: 2,
    offer: "Stock",
  },
  {
    part: "A42",
    name: "V-belt",
    source: "Metro Drives · Dealer",
    km: 4,
    offer: "Stock",
  },
  {
    part: "6205-2RS",
    name: "Ball bearing",
    source: "Axis Supply · Dealer",
    km: 7,
    offer: "Stock",
  },
  {
    part: "M80",
    name: "Induction motor",
    source: "North Coil · Workshop",
    km: 9,
    offer: "Repair",
  },
];
export function search(part: string) {
  return leads.filter((l) =>
    [l.part, l.name].some((value) =>
      value.toLowerCase().includes(part.trim().toLowerCase()),
    ),
  );
}
export const requests = [
  { part: "6205-2RS", factory: "River Mill", quantity: 2 },
  { part: "A42", factory: "East Packaging", quantity: 6 },
  { part: "M80", factory: "Summit Plastics", quantity: 1 },
];
