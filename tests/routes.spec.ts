import { test, expect } from "@playwright/test";
test("demo recovery journey", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Demo part / 01")).toBeVisible();
  await page.getByText("Find a part", { exact: true }).click();
  await page.getByLabel("Part number or name").fill("6205");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByText("Switch to supplier").click();
  await expect(page.getByText("River Mill")).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle")).toHaveCount(3);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
