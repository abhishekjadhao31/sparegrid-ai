import { test, expect } from "vitest";
import { parseRow } from "../lib/products";
const row = {
  name: "Test seal",
  manufacturer: "Test",
  number: "T1",
  description: "Test only",
  category: "Seals",
  bore_mm: "2",
  outer_mm: "4",
  material: "rubber",
  on_hand: "2",
  location_id: "01234567-1234-4123-8123-012345678901",
  condition: "new",
  currency: "EUR",
  price: "2.50",
  fulfilment_hours: "4",
};
test("only typed category fields and stock preferences reach the submission", () => {
  const data = parseRow(
    { ...row, state: "approved", active: "on", pressure_bar: "200" },
    false,
  );
  expect(data.product.specifications).toEqual({
    bore_mm: 2,
    outer_mm: 4,
    material: "rubber",
  });
  expect(data.stock.active).toBe(true);
  expect(data.product).not.toHaveProperty("state");
});
test("partial measurements allowed only on drafts", () => {
  const partial = { ...row, bore_mm: "" };
  expect(parseRow(partial, true).product.specifications).not.toHaveProperty(
    "bore_mm",
  );
  expect(() => parseRow(partial, false)).toThrow();
});
test("reject invalid stock, unsupported currency, unsafe evidence and invalid dimensions", () => {
  for (const invalid of [
    { on_hand: "-1" },
    { price: "0.001" },
    { currency: "USD" },
    { photo: "javascript:alert(1)" },
    { outer_mm: "-2" },
  ])
    expect(() => parseRow({ ...row, ...invalid }, false)).toThrow();
});
