import { expect, test } from "@playwright/test";

// @forge:test_case
// id: verification_mapping_browser_live
// name: Live verification mapping browser
// description: Read the repository exporter in Chromium, browse declared unit coverage by implementation scope, and inspect a test without losing the mapping or overflowing the viewport.
// component: component:dashboard_testing_view
// symbol: browses real model test levels and keeps mappings visible during inspection
// verifies: []
// environment:
//   mode: live
//   profile: local_browser
// execution:
//   target: viewer_system
// covers:
// - subject: code:render_verification_mappings
//   types: [system.happy]
//   description: The real local exporter supplies typed coverage and source pointers to the responsive mapping browser; Chromium selects scopes and inspects the declared test.
// @forge:end
test("browses real model test levels and keeps mappings visible during inspection", async ({ page }) => {
  await page.goto("/?page=Testing&validationView=mappings");
  await expect(page.getByRole("tab", {name: "Mappings", exact: true})).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", {name: /Implementation/}).click();
  await page.getByRole("button", {name: /^Unit \d+$/}).click();
  const scopes = page.getByLabel("Verification scopes");
  await expect(scopes.getByRole("button").first()).toBeVisible();
  await scopes.getByRole("button").first().click();
  const content = page.locator(".verification-mapping-content");
  await expect(content).toContainText(/unit\./);
  await expect(content).toContainText(/isolated/);
  await content.getByTestId("mapped-test").first().getByRole("button").first().click();
  await expect(page.getByRole("complementary", {name: "Verification details"}).getByRole("heading", {name: "Declared test coverage"})).toBeVisible();
  await expect(content).toContainText(/unit\./);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
});
