import { expect, test } from "vitest";
import { schema, search } from "../lib/demo";
test("matches codes regardless of case and space", () =>
  expect(search(" 6205-2rs ").map((l) => l.km)).toEqual([2, 7]));
test("finds workshop by component", () =>
  expect(search("motor")[0].offer).toBe("Repair"));
test("no unrelated fallback", () => expect(search("unknown")).toEqual([]));
test("rejects oversized query", () =>
  expect(schema.safeParse({ part: "a".repeat(61) }).success).toBe(false));
