import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  use: { baseURL: "http://127.0.0.1:4185", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop-light", use: { viewport: { width: 1438, height: 974 }, colorScheme: "light" } },
    { name: "narrow-dark", use: { viewport: { width: 900, height: 800 }, colorScheme: "dark", reducedMotion: "reduce" } },
  ],
  webServer: { command: "npm run dev -- --port 4185 --strictPort", url: "http://127.0.0.1:4185", reuseExistingServer: false },
});
