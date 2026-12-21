// Actual browser refresh/render timings against a caller-owned real model service.
import { chromium, expect } from "@playwright/test";
const [origin, seconds, clients, count] = process.argv.slice(2);
const browser = await chromium.launch();
const contexts = [];
try {
  const pages = await Promise.all(
    Array.from({ length: Number(clients) }, async () => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 950 },
        reducedMotion: "reduce",
      });
      contexts.push(context);
      const page = await context.newPage();
      await page.goto(origin + "/?page=Architecture");
      await expect(
        page.getByText("Connected Forge verification", { exact: true }).first(),
      ).toBeVisible();
      return page;
    }),
  );
  const deadline = performance.now() + Number(seconds) * 1000;
  const samples = await Promise.all(
    pages.map(async (page) => {
      const timings = [];
      while (performance.now() < deadline || timings.length < 2) {
        const response = page.waitForResponse(
          (r) =>
            r.url() === origin + "/forge-model.json" &&
            r.request().method() === "GET",
        );
        const started = performance.now();
        const refresh = page.getByRole("button", {
          name: "Refresh model",
          exact: true,
        });
        await refresh.click();
        const actual = await response;
        expect(actual.status()).toBe(200);
        const model = await actual.json();
        expect(model.model.container.length).toBe(Number(count));
        expect(model.findings.filter((f) => f.severity === "error")).toEqual(
          [],
        );
        await expect(refresh).toBeEnabled();
        await expect(
          page
            .getByText("Connected Forge verification", { exact: true })
            .first(),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        timings.push(performance.now() - started);
      }
      return timings;
    }),
  );
  console.log(JSON.stringify(samples.flat()));
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
}
