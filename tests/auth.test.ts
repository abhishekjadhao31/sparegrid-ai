import { test, expect } from "vitest";
import {
  dashboard,
  registration,
  credentials,
  organization,
  isAdmin,
} from "../lib/auth";
test("validates registration without locking out existing shorter passwords", () => {
  const input = { name: "Test", email: "test@example.org", password: "short" };
  expect(registration.safeParse(input).success).toBe(false);
  expect(credentials.safeParse(input).success).toBe(true);
  expect(credentials.safeParse({ ...input, email: "invalid" }).success).toBe(
    false,
  );
});
test("organization type never grants admin access", () => {
  const form = { person: "Jane", company: "Workshop", category: "admin" };
  expect(organization.safeParse(form).success).toBe(false);
  expect(
    organization.safeParse({ ...form, category: "workshop", company: "  " })
      .success,
  ).toBe(false);
  const user = {
    app_metadata: { sparegrid_admin: "true" },
    user_metadata: { sparegrid_admin: true },
  };
  expect(isAdmin(user)).toBe(false);
  expect(isAdmin({ app_metadata: { sparegrid_admin: true } })).toBe(true);
});

test("registration requires a nonblank name and routes by organization", () => {
  const form = {
    name: "  Operator ",
    email: "a@example.org",
    password: "test-password",
  };
  expect(registration.parse(form).name).toBe("Operator");
  expect(registration.safeParse({ ...form, name: "  " }).success).toBe(false);
  expect(dashboard("factory")).toBe("/factory");
  expect(dashboard("dealer")).toBe("/supplier");
  expect(dashboard("workshop")).toBe("/supplier");
});
