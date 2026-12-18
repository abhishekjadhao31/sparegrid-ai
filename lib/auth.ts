import { z } from "zod";
export const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});
const person = z.string().trim().min(1).max(100);
export const registration = credentials.extend({
  name: person,
  password: z.string().min(12).max(256),
});
export const organization = z.object({
  person,
  company: z.string().trim().min(1).max(120),
  category: z.enum(["factory", "dealer", "workshop"]),
});
export function isAdmin(user: { app_metadata: Record<string, unknown> }) {
  return user.app_metadata.sparegrid_admin === true;
}

export function dashboard(kind: string) {
  return kind === "dealer" || kind === "workshop" ? "/supplier" : "/factory";
}
