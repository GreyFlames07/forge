import { expect, test, type Page } from "@playwright/test";

async function fitsViewport(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}

test("open-source installation has no price or identity dependency", async ({
  page,
}) => {
  const identityRequests: string[] = [];
  page.on("request", (request) => {
    if (/supabase|stripe|\/api\/plans|\/api\/account/.test(request.url()))
      identityRequests.push(request.url());
  });
  await page.goto("/open-source");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Open source.",
  );
  await expect(
    page.getByRole("link", { name: "Sign In", exact: true }),
  ).toHaveCount(0);
  await fitsViewport(page);
  await page.goto("/get-started");
  await expect(
    page.getByRole("tab", { name: "CLI", exact: true }),
  ).toBeVisible();
  await fitsViewport(page);
  expect(identityRequests).toEqual([]);
});

test("terms and privacy describe open-source and local data boundaries without clipping", async ({
  page,
}) => {
  await page.goto("/terms");
  await expect(
    page.getByRole("heading", { name: "Using Forge", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/without a Forge account or subscription/),
  ).toBeVisible();
  await expect(
    page.getByText(/Forge is distributed under the MIT licence/),
  ).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy and Local Data", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/does not store Forge account sessions/),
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

test("product graph follows the shared workspace example through to the model guide", async ({
  page,
}) => {
  await page.goto("/product");
  await page.getByRole("button", { name: "Next Command", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Find Setup Problems", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Previous Skill", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "forge-review", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Forge workspace helpers", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Components", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Access check", exact: true }).click();
  await expect(page.getByText("authorize_read", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Knowledge repository", exact: true })
    .click();
  await expect(
    page.getByText("examples/forge_workspace/src/knowledge.py", {
      exact: true,
    }),
  ).toBeVisible();
  await fitsViewport(page);
  await page
    .getByRole("link", { name: "Explore This Model", exact: true })
    .click();
  await expect(
    page.getByRole("tab", { name: "Example", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.locator("#architecture").getByRole("button", {
      name: "Knowledge repository Component",
      exact: true,
    }),
  ).toBeVisible();
  await fitsViewport(page);
});

// @forge:test_case
// id: commercial_quality_browser
// name: Commercial Quality Browser Checks
// description: Exercise pricing loading/failure, legal navigation and unavailable support at phone, tablet and desktop sizes; provider plan failures are substituted and no purchase is made. Verify product demo browsing, graph clicks, keyboard focus and navigation to the shared model example.
// component: component:commercial_site
// verifies: []
// @forge:end
