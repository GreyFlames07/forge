import { expect, test, type Page } from "@playwright/test";

async function fitsViewport(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}

test("pricing loading and failure states remain readable without horizontal overflow", async ({
  page,
}) => {
  let fail!: () => void;
  const response = new Promise<void>((resolve) => {
    fail = resolve;
  });
  await page.route("**/api/plans", async (route) => {
    await response;
    await route.fulfill({ status: 503, json: { error: "Unavailable" } });
  });
  await page.goto("/pricing");
  await expect(page.getByText("Loading pricing…")).toBeVisible();
  await fitsViewport(page);
  fail();
  await expect(page.getByText("Pricing unavailable")).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("tab", { name: "Annually" }).click();
  await expect(page.getByText("Pricing unavailable")).toBeVisible();
  await fitsViewport(page);
});

for (const payload of [
  null,
  [],
  { plans: [{ cycle: "monthly", amount: -1, currency: "invalid" }] },
]) {
  test(`malformed pricing stays actionable: ${JSON.stringify(payload)}`, async ({
    page,
  }) => {
    await page.route("**/api/plans", (route) =>
      route.fulfill({ json: payload }),
    );
    await page.goto("/pricing");
    await expect(page.getByText("Pricing unavailable")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Monthly" })).toBeVisible();
    await fitsViewport(page);
  });
}

test("terms and privacy are reachable and describe draft boundaries without clipping", async ({
  page,
}) => {
  await page.goto("/terms");
  await expect(
    page.getByRole("heading", { name: "Product Terms", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/rather than charging for each application/),
  ).toBeVisible();
  await expect(
    page.getByText(/Nothing in these terms excludes rights/),
  ).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy Notice", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/without a complete automated retention/),
  ).toBeVisible();
  await fitsViewport(page);
});

test("support does not accept messages or claim delivery without a channel", async ({
  page,
}) => {
  await page.goto("/support");
  await expect(page.getByRole("status")).toContainText(
    "does not collect or send messages",
  );
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await fitsViewport(page);
  await page.getByRole("link", { name: "Current Release Status" }).click();
  await expect(page).toHaveURL(/\/status$/);
});

// @forge:test_case
// id: commercial_quality_browser
// name: Commercial Quality Browser Checks
// description: Exercise pricing loading/failure, legal navigation and unavailable support at phone, tablet and desktop sizes; provider plan failures are substituted and no purchase is made.
// component: component:commercial_site
// verifies: []
// @forge:end
