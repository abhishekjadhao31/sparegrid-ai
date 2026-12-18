import { test, expect } from "@playwright/test";
test("demo recovery journey", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".preview")).toContainText("Sample workspace");
  await page.getByText("Find spare parts", { exact: true }).click();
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
test("private routes require a session", async ({ page }) => {
  for (const route of ["factory", "supplier", "admin", "onboarding"]) {
    await page.goto("/" + route);
    await expect(page).toHaveURL(/\/login/);
  }
});
test("account, tenant onboarding, authorization and logout with local Auth double", async ({
  page,
}) => {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  const email = crypto.randomUUID() + "@example.test";
  const submit = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-only-password");
  await submit("Create account");
  await expect(page).toHaveURL(/onboarding/);
  await page.reload();
  await expect(page.getByLabel("Your name")).toHaveValue("Test Person");
  await page.getByLabel("Organization name").fill("Test tenant");
  await page.getByLabel("Organization type").selectOption("workshop");
  await submit("Create organization");
  await expect(page).toHaveURL(/supplier/);
  await page.reload();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  if (page.viewportSize()!.width >= 1024) {
    const toggle = page.getByRole("button", { name: "Toggle sidebar" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
  }
  await page.getByRole("button", { name: "Find a page" }).click();
  await page.getByLabel("Search navigation").fill("locations");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Search navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Account menu" }).click();
  expect(runtimeErrors).toEqual([]);
  await submit("Sign out");
  await expect(page).toHaveURL(/login/);
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Duplicate");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-only-password");
  await submit("Create account");
  await expect(page.getByRole("status")).toContainText("already registered");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong");
  await submit("Sign in");
  await expect(page.getByRole("status")).toContainText("Sign-in failed");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-only-password");
  await submit("Sign in");
  await expect(page).toHaveURL(/supplier/);
  await page.getByRole("button", { name: "Supplier", exact: true }).click();
  await page.getByText("Switch to factory").click();
  await expect(page.locator("h1")).toHaveText("Operations overview");
  await page.getByRole("button", { name: "Factory", exact: true }).click();
  await page.getByText("Switch to supplier").click();
  await expect(page.locator("h1")).toHaveText("Supply overview");
  await page.goto("/admin");
  await expect(page.getByRole("status")).toHaveText(
    "Administrator access required.",
  );
  await page.getByRole("button", { name: "Account menu" }).click();
  await submit("Sign out");
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/supplier");
  await expect(page).toHaveURL(/\/login/);
});
test("trusted admin metadata allows the administration page", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@example.test");
  await page.getByLabel("Password").fill("demo-only-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  if (page.viewportSize()!.width < 1024)
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Administration" }).click();
  await expect(page.locator("h1")).toHaveText("Administration");
});

test("signup without a session grants no access", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Your name").fill("No session");
  await page
    .getByLabel("Email")
    .fill("no-session-" + crypto.randomUUID() + "@example.test");
  await page.getByLabel("Password").fill("demo-only-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/login/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/login/);
});
test("registration prevents repeat clicks and distinguishes email quota from throttling", async ({
  page,
}) => {
  for (const [email, notice] of [
    ["quota@example.test", "email sending limit"],
    ["limited@example.test", "temporarily limited"],
  ]) {
    await page.goto("/register");
    await page.getByLabel("Your name").fill("Test");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("demo-only-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByRole("button", { name: "Creating account…" }),
    ).toBeDisabled();
    await expect(page.getByRole("status")).toContainText(notice);
    await expect(
      page.getByText("Explore sample records without signing in"),
    ).toHaveAttribute("href", "/demo/factory");
  }
});

test("factory search tolerates late extension attributes", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (/hydration|hydrated|fdprocessedid/i.test(message.text()))
      warnings.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.querySelectorAll("#part, form button").forEach((control) => {
        control.setAttribute("fdprocessedid", "early");
      });
    });
  });
  await page.goto("/demo/factory");
  const input = page.getByLabel("Part number or name");
  const button = page.getByRole("button", { name: "Search" });
  for (const control of [input, button]) {
    await control.evaluate((node) =>
      node.setAttribute("fdprocessedid", "late"),
    );
    await expect(control).not.toHaveAttribute("fdprocessedid");
  }
  await input.fill("6205");
  await button.click();
  await expect(
    page.getByRole("heading", { name: /local leads for 6205/ }),
  ).toBeVisible();
  expect(warnings).toEqual([]);
});
