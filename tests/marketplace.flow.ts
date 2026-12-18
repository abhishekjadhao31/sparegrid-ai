import { test, expect, type Page } from "@playwright/test";
import { completeOrder } from "./complete-order";
async function shot(p: Page, n: string) {
  await p.screenshot({
    path:
      (process.env.SG_SHOTS
        ? "docs/marketplace/"
        : "test-results/marketplace/") +
      n +
      ".png",
    fullPage: true,
    animations: "disabled",
  });
}
async function responsive(page: Page, stage: string) {
  const original = page.viewportSize()!;
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await expect(page.locator("body")).not.toContainText(
      /SG-[0-9A-F]{8,}|\[object Object\]/,
    );
    if (process.env.SG_UI)
      await page.screenshot({
        path: "docs/ui-verification/" + stage + "-" + width + ".png",
        fullPage: true,
        animations: "disabled",
      });
  }
  await page.setViewportSize(original);
}
const password = "demo-only-password";
const inventory = "/supplier/inventory?tab=stock";
const name = "Test · Northern Supply";
async function register(p: Page, supplier: boolean) {
  await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await p.goto("/register");
  await p.getByLabel("Your name").fill("Test operator");
  await p.getByLabel("Email").fill(crypto.randomUUID() + "@example.test");
  await p.getByLabel("Password").fill(password);
  await p.getByRole("button", { name: "Create account" }).click();
  await p
    .getByLabel("Organization name")
    .fill(supplier ? name : "Test · Factory");
  if (supplier) await p.getByLabel("Organization type").selectOption("dealer");
  await p.getByRole("button", { name: "Create organization" }).click();
  await expect(p).toHaveURL(supplier ? /supplier/ : /factory/);
  if (supplier) {
    await expect(p.getByText("Set up your supply business")).toBeVisible();
    await p.getByText("Business information", { exact: true }).click();
    await p
      .getByLabel("Capabilities and service area")
      .fill("Test regional supply");
    await shot(p, "onboarding");
    await p.getByText("Save business information").click();
    await expect(p).toHaveURL(/saved=1/);
    await p.goto(inventory);
    await expect(p.getByRole("table")).toBeVisible();
    await expect(p.getByRole("button", { name: "Import CSV" })).toBeVisible();
    await expect(p.getByText(/No catalogue entries available/)).toBeVisible();
    await expect(p.getByText(/LAB-B25|Sample workspace/)).toHaveCount(0);
    await shot(p, "empty");
    await p.goto(inventory + "&add=1");
    await expect(p.getByRole("dialog")).toBeVisible();
  } else await p.goto("/factory/recovery?tab=locations");
  const scope = supplier ? p.getByRole("dialog") : p;
  await scope
    .getByLabel("Site name")
    .fill(supplier ? "Test warehouse" : "Test plant");
  await scope.getByLabel("Latitude").fill(supplier ? "60.1" : "60");
  await scope.getByLabel("Longitude").fill("25");
  await scope.getByText("Save location").click();
  await expect(p).toHaveURL(/saved/);
}
test("genuine partition from zero products to recovered machine", async ({
  browser,
  page,
}) => {
  test.setTimeout(180000);
  const buyer = await browser.newPage({ viewport: page.viewportSize()! }),
    admin = await browser.newPage({ viewport: page.viewportSize()! });
  try {
    await register(page, true);
    await page.goto(inventory);
    await page.getByRole("button", { name: "Add product" }).click();
    const form = page.getByRole("dialog");
    await expect(form.getByLabel("Product name")).toBeVisible();
    await shot(page, "add");
    await form.getByText("Scan label").click();
    const p = page;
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

    await form.getByText("Use as manufacturer part number").click();
    await expect(form.getByLabel("Manufacturer part number")).toHaveValue(
      "LAB-B25",
    );
    for (const [label, value] of [
      ["Product name", "Test sealed bearing"],
      ["Manufacturer", "Test Works"],
      ["Manufacturer part number", "TST-782"],
      ["Description", "Sealed bearing for conveyor"],
      ["Bore (mm)", "25"],
      ["Outer (mm)", "52"],
      ["Width (mm)", "15"],
      ["Quantity", "5"],
      ["Unit price", "20"],
    ])
      await form.getByLabel(label, { exact: true }).fill(value);
    await form.getByLabel(/Publish stock/).check();
    await shot(page, "submission");
    await form.getByText("Save draft").click();
    await page.getByText("Edit submission").click();
    await form.getByText("Validate and save listing").click();
    await expect(page.getByText(/Automated validation passed/)).toBeVisible();
    await expect(page.getByText(/Review required/)).toHaveCount(0);
    await expect(
      page.getByRole("table").getByText("Published", { exact: true }),
    ).toBeVisible();
    await page.getByText("Confirm stock", { exact: true }).click();
    await page.getByLabel("I counted 5 units").check();
    await page.getByText("Confirm physical count").click();
    await expect(page.getByText("Never counted")).toHaveCount(0);
    await shot(page, "published");
    await register(buyer, false);
    await buyer.goto("/factory/recovery?tab=search");
    for (const q of [
      "TST-782",
      "sealed bearring",
      "sealed bearing for conveyor",
    ]) {
      await buyer.getByLabel("Part number or description").fill(q);
      await buyer.getByText("Search nearby").click();
      await expect(buyer).toHaveURL(new RegExp(q.split(" ")[0]));
      await expect(
        buyer.getByRole("article").filter({ hasText: name }),
      ).toContainText("TST-782");
      const related = buyer.getByRole("complementary", {
        name: "Related catalogue entries",
      });
      await expect(related).toContainText("384 dimensions", { timeout: 30000 });
      await expect(related).toContainText("TST-782");
      console.log("Dynamic", await related.locator("small").textContent());
    }
    await shot(buyer, "discovery");
    const card = buyer.getByRole("article").filter({ hasText: name });
    await card.getByText("View details", { exact: true }).click();
    await expect(card.getByText(/Bore \(mm\) 25/)).toBeVisible();
    await responsive(buyer, "discovery");
    await card.getByRole("link", { name: "Request spare part" }).click();
    for (const [label, value] of [
      ["Machine name", "Test conveyor"],
      ["Machine model", "A"],
      ["Breakdown description", "Noise"],
    ])
      await buyer.getByLabel(label).fill(value);
    await buyer.getByText("Continue").click();
    await expect(
      buyer.getByLabel("Catalogue part").locator("option:checked"),
    ).toContainText("TST-782");
    await buyer.getByLabel("Required quantity").fill("3");
    await buyer.getByText("Continue").click();
    await buyer.getByLabel("Delivery deadline").fill("2099-01-01T01:00");
    await buyer.getByLabel("Downtime €/hour").fill("100");
    await buyer.getByText("Continue").click();
    await buyer.getByRole("button", { name: "Report breakdown" }).click();
    await buyer.getByText("Find recovery options").click();
    await completeOrder(page, buyer, name, async (p, stage) => {
      await expect(p.locator("body")).toContainText("TST-782");
      await responsive(p, stage);
    });
    await shot(buyer, "completed");
    // Only the second, conflicting definition needs review. The order above had no admin interaction.
    await page.goto(inventory + "&add=1");
    await form.getByText("New product", { exact: true }).click();
    for (const [label, value] of [
      ["Product name", "Test sealed bearing"],
      ["Manufacturer", "Test Works"],
      ["Manufacturer part number", "tst 782"],
      ["Description", "Test disputed bearing"],
      ["Bore (mm)", "30"],
      ["Outer (mm)", "52"],
      ["Width (mm)", "15"],
      ["Unit price", "21"],
    ])
      await form.getByLabel(label, { exact: true }).fill(value);
    await form.getByLabel(/Publish stock/).check();
    await form.getByText("Validate and save listing").click();
    await expect(page.getByText(/Catalogue conflict/)).toBeVisible();
    await expect(page.locator("td[data-label=Available]")).toHaveText("2");
    await shot(page, "conflict");
    await admin.goto("/login");
    await admin.getByLabel("Email").fill("admin@example.test");
    await admin.getByLabel("Password").fill(password);
    await admin.getByRole("button", { name: "Sign in" }).click();
    await admin.getByRole("link", { name: "Administration" }).click();
    await expect(admin.getByText("Approve product")).toBeDisabled();
    await expect(admin.getByText(/Test regional supply/)).toBeVisible();
    await shot(admin, "review");
    await admin.getByLabel("Review note").fill("Check the bore");
    await admin
      .getByRole("button", { name: "Request corrections", exact: true })
      .click();
    await expect(
      admin.getByText("Changes requested", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await page.getByText("Edit submission").click();
    await form.getByLabel("Bore (mm)").fill("25");
    await form.getByLabel("Condition").selectOption("used");
    await form.getByText("Validate and save listing").click();
    await expect(page.getByText(/Linked to existing catalogue/)).toBeVisible();
    await expect(page.locator("td[data-label=Available]")).toHaveCount(2);

    await page.goto(inventory + "&import=1");
    await form.getByLabel("Products CSV").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "name,manufacturer,number,category,description,on_hand,price,condition,fulfilment_hours\nTest filter,Test,TF1,Filters,Test,3,2,new,1\nTest belt,Test,TB1,Belts,Test,2,3,used,2",
      ),
    });
    await form.getByText("Import drafts").click();
    await expect(page.getByText("Edit submission")).toHaveCount(2);
    await buyer.goto("/factory/recovery?tab=search");
    await buyer.getByText(/Unmatched sourcing/).click();
    await buyer
      .getByLabel("Part, quantity and requirements")
      .fill("Test unmet requirement");
    await buyer.getByText("Save private requirement").click();
    await expect(buyer).toHaveURL(/saved=1/);
    await expect(
      buyer.getByText("Test unmet requirement", { exact: true }),
    ).toHaveCount(1);
  } finally {
    await buyer.close();
    await admin.close();
  }
});
