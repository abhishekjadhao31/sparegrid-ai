import { completeOrder } from "./complete-order";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test, expect, type Page } from "@playwright/test";
// Keep the loopback authentication/database process alive across Next restarts.
async function checkRestart(supplier: Page, factory: Page) {
  const path = new URL(supplier.url()).search;
  const origin = "http://127.0.0.1:3102";
  for (let boot = 0; boot < 2; boot++) {
    const server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3102",
      ],
      {
        env: {
          ...process.env,
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3101",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-test-only",
        },
        stdio: "inherit",
      },
    );
    const stopped = once(server, "exit");
    try {
      await expect
        .poll(
          async () =>
            fetch(origin)
              .then((r) => r.ok)
              .catch(() => false),
          { timeout: 15000 },
        )
        .toBe(true);
      expect(server.exitCode).toBeNull();
      await supplier.goto(origin + "/supplier/inventory" + path);
      await factory.goto(origin + "/factory/recovery" + path);
      for (const p of [supplier, factory])
        await expect(
          p
            .locator("article span")
            .filter({ hasText: /^Recovered$/ })
            .first(),
        ).toBeVisible();
      await expect(supplier.getByText("On hand · 2")).toBeVisible();
    } finally {
      server.kill();
      await stopped;
    }
  }
}
async function capture(p: Page, name: string, all = false) {
  if (!process.env.SG_SHOTS || p.viewportSize()!.width === 375) return;
  await expect(
    p.locator('main:not([role="status"]):visible').first(),
  ).toBeVisible();
  await expect(p.getByText("Loading workspace…")).not.toBeVisible();
  if (name === "locations")
    await expect(p.locator(".leaflet-interactive").first()).toBeVisible();
  if (name === "quote")
    await expect(p.getByLabel(/I verified application/)).toBeVisible();
  const old = p.viewportSize()!;
  for (const width of all ? [375, 768, 1024, 1440, 1920] : [1440]) {
    await p.setViewportSize({ width, height: 950 });
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await expect
      .poll(
        () =>
          p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        { message: name + " " + width },
      )
      .toBeLessThanOrEqual(0);
    await p.screenshot({
      path: "docs/screenshots/" + name + "-" + width + ".png",
      animations: "disabled",
      fullPage: true,
    });
  }
  await p.setViewportSize(old);
}
async function setup(p: Page, name: string, supply: boolean) {
  const email = crypto.randomUUID() + "@example.test";
  await p.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  if (supply) {
    await p.goto("/");
    await capture(p, "home", true);
    await p.goto("/login");
    await capture(p, "login");
  }
  await p.goto("/register");
  if (supply) await capture(p, "registration");
  await p.getByLabel("Your name").fill("Operator");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill("demo-only-password");
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p).toHaveURL(/onboarding/);
  await expect(p.getByLabel("Your name")).toHaveValue("Operator");
  if (supply) await capture(p, "onboarding");
  await p.getByLabel("Organization name").fill(name);
  await p.getByRole("button", { name: "Create organization" }).click();
  await expect(p).toHaveURL(/factory/);
  const path = supply ? "/supplier/inventory" : "/factory/recovery";
  await p.goto(path + "?tab=locations");
  await p.getByLabel("Site name").fill(name);
  await p.getByLabel("Latitude").fill(supply ? "60.1" : "60");
  await p.getByLabel("Longitude").fill("25");
  await p.getByText("Save location").click();
  await expect(p).toHaveURL(/saved/);
  await p.reload();
  await expect(p.getByText("Saved locations (1)").locator("..")).toContainText(
    name,
  );
  if (supply) await capture(p, "locations");
  await p.goto(path);
  await expect(p.getByText(/No catalogue entries available/)).toBeVisible();
  await expect(p.getByText(/LAB-B25/)).toHaveCount(0);
  const enrolled = await p.request.post(
    "http://127.0.0.1:3101/fixtures/enroll",
    { data: { email } },
  );
  expect(enrolled.ok()).toBe(true);
  await p.reload();
  await expect(p.getByText("Sample workspace")).toBeVisible();
  if (supply) {
    await p.getByRole("button", { name: "Add inventory" }).click();
    await expect(p.getByRole("combobox", { name: "Location" })).toHaveValue(
      /.+/,
    );
  } else {
    await p.goto("/factory/recovery?tab=search");
    await expect(
      p.getByRole("button", { name: "Request availability" }),
    ).toHaveCount(0);
    const image = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 780;
      c.height = 180;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 780, 180);
      ctx.fillStyle = "black";
      ctx.font = "bold 88px Arial";
      ctx.fillText("LAB-B25", 110, 120);
      return c.toDataURL().split(",")[1];
    });
    const chooser = p.waitForEvent("filechooser", { timeout: 10000 });
    await p.getByRole("button", { name: "Upload photo" }).click();
    await (
      await chooser
    ).setFiles({
      name: "label.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    });
    await expect(p.getByLabel("Extracted part number")).toHaveValue(/LAB-B25/, {
      timeout: 30000,
    });
    await p.getByText("Use extracted text for search").click();
    await expect(p.getByLabel("Part number or description")).toHaveValue(
      "LAB-B25",
    );
    await capture(p, "label");
    await p.goto(path + "?tab=new");
  }
}
test("two organizations exchange an availability request through PostgreSQL", async ({
  browser,
  page,
}, info) => {
  test.setTimeout(220000);
  page.setDefaultTimeout(10000);
  const name =
    "Atlas Industrial " +
    (info.project.name === "desktop" ? "Supply" : "North");
  const buyer = await browser.newPage({ viewport: page.viewportSize()! });
  buyer.setDefaultTimeout(10000);
  buyer.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
  buyer.on("response", (r) => {
    if (r.url().includes("/minilm/") && r.status() >= 400)
      console.log(
        "MiniLM asset response",
        new URL(r.url()).pathname,
        r.status(),
      );
  });
  try {
    await setup(page, name, true);
    await page.getByLabel("Filter catalogue").fill("LAB-B25");
    await expect(page.getByLabel("Catalogue part")).toHaveValue("");
    await page.getByLabel("Catalogue part").selectOption({ index: 1 });
    await capture(page, "add-stock");
    await page.getByLabel("On hand").fill("5");
    await page.getByLabel("Unit price").fill("20");
    await page.getByLabel("Publish stock").check();
    await page.getByText("Save listing").click();
    await expect(page.locator("td[data-label=Available]")).toHaveText("5");
    await capture(page, "stock", true);
    await page.getByRole("button", { name: "Import CSV" }).click();
    await expect(
      page.getByRole("dialog", { name: "Import listings" }),
    ).toBeVisible();
    await capture(page, "csv");
    await page.keyboard.press("Escape");
    await page.getByText("Confirm stock", { exact: true }).click();
    await page.getByLabel("I counted 5 units").check();
    await page.getByText("Confirm physical count").click();
    await expect(page.getByText("Never counted")).toHaveCount(0);
    await expect(page.getByText("Stock verification required")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await setup(buyer, "Meridian Manufacturing", false);
    for (const [label, value] of [
      ["Machine name", "Industrial Electric Motor"],

      ["Machine model", "A"],
      ["Breakdown description", "Noise"],
    ])
      await buyer.getByLabel(label).fill(value);
    await buyer.getByText("Continue").click();
    await expect(buyer.getByLabel("Catalogue part")).toContainText("LAB-B25");
    await expect(buyer.getByLabel("Catalogue part")).toHaveValue("");
    await buyer.getByLabel("Catalogue part").selectOption({ index: 1 });
    await buyer.getByLabel("Required quantity").fill("3");
    await capture(buyer, "breakdown-form");
    await buyer.getByText("Continue").click();
    await expect(buyer.getByRole("combobox", { name: "Location" })).toHaveValue(
      /.+/,
    );
    for (const [label, value] of [
      ["Delivery deadline", "2099-01-01T01:00"],
      ["Downtime €/hour", "100"],
    ])
      await buyer.getByLabel(label).fill(value);
    await buyer.getByLabel("Urgency").selectOption("critical");
    await buyer.getByText("Continue").click();
    await buyer.getByRole("button", { name: "Report breakdown" }).click();
    await expect(buyer.getByText("Find recovery options")).toBeVisible();
    await expect(buyer.getByText(/Bore \(mm\) 25/)).toBeVisible();
    await capture(buyer, "report");
    await buyer.goto("/factory");
    await capture(buyer, "factory", true);
    await buyer.goto("/factory/recovery");
    await capture(buyer, "breakdowns");
    await buyer.getByText("Find parts", { exact: true }).click();
    await buyer.getByLabel("Part number or description").fill("sealed bearing");
    await buyer.getByRole("button", { name: "Search nearby" }).click();
    await expect(buyer).toHaveURL(/sealed/);
    const related = buyer.getByRole("complementary", {
      name: "Related catalogue entries",
    });
    await expect(related).toContainText("384 dimensions", { timeout: 30000 });
    await expect(related.getByRole("link").first()).toContainText("bearing");
    await expect(
      related.getByRole("link").filter({ hasText: "LAB-B26" }),
    ).toContainText("Incompatible");
    await capture(buyer, "search", true);
    console.log(
      "MiniLM cold",
      await related.locator("small").textContent(),
      await related.getByRole("link").first().innerText(),
    );
    await buyer
      .getByLabel("Part number or description")
      .fill("hydraulic filter required for maintenance");
    await buyer.getByRole("button", { name: "Search nearby" }).click();
    await expect(related).toContainText("0 new catalogue embeddings", {
      timeout: 20000,
    });
    await expect(related.getByRole("link").first()).toContainText("LAB-F10");
    console.log(
      "MiniLM cached",
      await related.locator("small").textContent(),
      await related.getByRole("link").first().innerText(),
    );
    await buyer.route("**/minilm/**", (route) => route.abort());
    await buyer.getByLabel("Part number or description").fill("sealed bearing");
    await buyer.getByRole("button", { name: "Search nearby" }).click();
    await expect(buyer.getByText(/MiniLM unavailable/)).toBeVisible();
    await expect(
      buyer.getByText(/Conflicts|Incompatible/).first(),
    ).toBeAttached();
    await expect(
      buyer.getByText(/Insufficient technical/).first(),
    ).toBeAttached();
    await buyer.getByText("Estimate downtime costs").click();
    for (const [label, value] of [
      ["Conventional hours", "8"],
      ["Alternative hours", "2"],
      ["Additional cost", "50"],
    ])
      await buyer.getByLabel(label).fill(value);
    await expect(buyer.getByText(/net benefit €550/)).toBeVisible();
    await buyer.route("https://tile.openstreetmap.org/**", (route) =>
      route.abort(),
    );
    await buyer.getByText("Show supplier map").click();
    await expect(buyer.getByText(/Map tiles unavailable/)).toBeVisible();
    await expect(buyer.locator(".leaflet-interactive").first()).toBeVisible();
    await buyer.locator(".leaflet-interactive").first().click({ force: true });
    await expect(buyer.locator(".leaflet-popup")).toContainText("LAB-B25");
    await capture(buyer, "supplier-map");
    await buyer.getByText("Show list").click();
    await expect(buyer.getByText("Upload photo")).toBeVisible();
    await buyer.getByLabel("Label image").setInputFiles({
      name: "bad.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
    await expect(buyer.getByText(/Unable to read image/)).toBeVisible();
    expect(
      await buyer.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const listing = buyer.getByRole("article").filter({ hasText: name });
    await expect(listing).toContainText("11.1 km");
    await completeOrder(page, buyer, name, capture);
    await capture(buyer, "recovery");
    if (info.project.name === "desktop") await checkRestart(page, buyer);
    await page.goto("/supplier");
    await expect(page.getByText("Supply overview")).toBeVisible();
    await capture(page, "supplier", true);
    await buyer.goto("/factory/recovery?tab=analytics");
    await capture(buyer, "analytics");
    await buyer.goto("/factory/recovery?tab=orders");
    await capture(buyer, "orders");
    await page.goto("/supplier/inventory?tab=settings");
    await expect(page.getByText("Workspace settings")).toBeVisible();
    await capture(page, "settings");
    await page.goto("/supplier/inventory?tab=holds");
    await capture(page, "reservations-list");
  } finally {
    await buyer.close();
  }
});
