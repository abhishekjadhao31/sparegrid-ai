import { expect, type Page } from "@playwright/test";
export async function completeOrder(
  page: Page,
  buyer: Page,
  name: string,
  capture: (p: Page, n: string) => Promise<void>,
) {
  const listing = buyer.getByRole("article").filter({ hasText: name });
  await listing.getByLabel("Optional message").fill("Count please");
  await listing.getByText("Request availability").click();
  await expect(buyer.getByText(/Count please/)).toBeVisible();
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|fdprocessedid/i.test(message.text())
    )
      hydrationErrors.push(message.text());
  });
  // Reproduce extension-modified controls on a full inventory page load.
  await page.route(
    "**/supplier/inventory*",
    async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const body = html.replace(
        /<(button|input|select|textarea)\b/g,
        '<$1 fdprocessedid="extension-test"',
      );
      expect(body).not.toEqual(html);
      await route.fulfill({ response, body });
    },
    { times: 1 },
  );
  await page.reload();
  await expect(page.locator("[fdprocessedid]")).toHaveCount(0);
  await page.goto("/supplier/inventory?tab=orders");
  await expect(page.getByText(/Review request/)).toBeVisible();
  await capture(page, "incoming");
  await page.getByText(/Review request/).click();
  await expect(page.getByText(/Count please/)).toBeVisible();

  for (const p of [page, buyer]) p.on("dialog", (d) => d.accept());
  async function act(p: Page, label: string, action: string) {
    await p.getByRole("button", { name: label, exact: true }).click();
    if (
      [
        "confirm",
        "accept",
        "dispatch",
        "deliver",
        "receive",
        "recover",
      ].includes(action)
    )
      await p.getByRole("button", { name: "Confirm action" }).click();
    await expect(p).toHaveURL(new RegExp("updated=" + action + "(?:#|$)"));
  }
  await act(page, "Confirm availability", "confirm");
  expect(hydrationErrors).toEqual([]);
  await page.getByText("Prepare quotation").click();
  for (const [label, value] of [
    ["Quoted unit price", "20"],
    ["Preparation hours", "1"],
    ["Total fulfilment hours", "1"],
    ["Valid until", "2099-01-01T00:00"],
  ])
    await page.getByLabel(label).fill(value);
  await act(page, "Send quotation", "quote");
  await expect(page.getByText(/Quote 1 · €60.00/)).toBeVisible();
  await buyer.reload();
  await buyer.getByRole("button", { name: /Notifications/ }).click();
  await expect(
    buyer.getByRole("link", { name: /Quotation received/ }),
  ).toBeVisible();
  await act(buyer, "Mark all as read", "mark_all");
  await expect(buyer.getByText(/Notifications · 0 unread/)).toBeVisible();
  await capture(buyer, "notifications");
  await buyer.getByRole("link", { name: /Quotation received/ }).click();
  await capture(buyer, "quote");
  const suitability = buyer.getByLabel(/I verified application/);
  await expect(suitability).not.toBeChecked();
  await buyer
    .getByRole("button", { name: "Accept and reserve", exact: true })
    .click();
  await expect(
    buyer.getByRole("dialog", { name: "Confirm action" }),
  ).toHaveCount(0);
  await expect(suitability).toBeFocused();
  await suitability.check();
  await act(buyer, "Accept and reserve", "accept");
  await expect(buyer.getByText(/Reservation held · 3 units/)).toBeVisible();
  await page.reload();
  const orderUrl = page.url();
  async function checkStock(reserved: string) {
    await page.goto("/supplier/inventory");
    await expect(page.locator("td[data-label=Available]")).toHaveText("2");
    await expect(page.locator("td[data-label=Reserved]")).toHaveText(reserved);
  }
  await checkStock("3");
  await page.goto(orderUrl);
  await expect(
    page.getByRole("button", { name: "Mark ready for collection" }),
  ).toBeVisible();
  await capture(page, "reservation");
  await expect(page.getByText("On hand · 5")).toBeVisible();
  await act(page, "Mark ready for collection", "ready");
  await page.getByLabel("Delivery method").fill("Collection");
  const withEta = page.viewportSize()!.width > 500;
  if (withEta)
    await page.getByLabel(/Estimated arrival/).fill("2098-12-31T16:30");
  await act(page, "Dispatch reserved stock", "dispatch");
  await checkStock("0");
  await page.goto(orderUrl);
  await expect(
    page.getByRole("button", { name: "Report delivery or handover" }),
  ).toBeVisible();
  if (withEta) {
    await expect(
      page.locator('time[datetime^="2098-12-31T16:30"]'),
    ).toBeVisible();
    await expect(page.getByText(/ETA .*2098/)).toBeVisible();
  } else
    await expect(page.getByText(/Arrival time not specified/)).toBeVisible();
  await capture(page, "fulfilment");
  await act(page, "Report delivery or handover", "deliver");
  await buyer.reload();
  await act(buyer, "Confirm receipt", "receive");
  await act(buyer, "Record machine recovery", "recover");
  await page.reload();
  await expect(page.getByText("On hand · 2")).toBeVisible();
  for (const p of [page, buyer]) {
    await expect(
      p
        .locator("article span")
        .filter({ hasText: /^Recovered$/ })
        .first(),
    ).toBeVisible();
    await p.getByText(/Recovery timeline/).click();
    await expect(
      p.getByText("Machine recovery recorded", { exact: true }),
    ).toBeVisible();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
}
