import { expect, test } from "vitest";
import { change, orderError } from "../lib/orders";
const request = crypto.randomUUID();
const quote = {
  action: "quote",
  request,
  quantity: "3",
  price: "20.00",
  currency: "EUR",
  charges: "0",
  prep: "1",
  transit: "",
  hours: "1",
  valid_until: "2099-01-02T12:30",
  note: "",
};
test("terms are UTC and the client cannot supply totals or identity", () => {
  expect(change.parse({ ...quote, total: 1, actor: "admin" })).toEqual({
    ...quote,
    valid_until: "2099-01-02T12:30:00.000Z",
  });
});
test("malformed quotes are rejected", () => {
  for (const invalid of [
    { price: "NaN" },
    { currency: "USD1" },
    { charges: "-1" },
    { price: "3.001" },
    { quantity: "0" },
    { valid_until: "2099-02-30T12:30" },
  ])
    expect(change.safeParse({ ...quote, ...invalid }).success).toBe(false);
});
test("acceptance requires a specific quote and suitability attestation", () => {
  const input = { action: "accept", request, quote: crypto.randomUUID() };
  expect(change.safeParse(input).success).toBe(false);
  expect(change.safeParse({ ...input, validated: "on" }).success).toBe(true);
  expect(change.safeParse({ ...input, action: "force" }).success).toBe(false);
});
test("RPC messages map to safe recovery guidance", () => {
  expect(orderError("P0001", "Quotation changed")).toBe("changed");
  expect(orderError("42501", "private detail")).toBe("denied");
  expect(orderError("XX000", "internal detail")).toBe("failure");
});
