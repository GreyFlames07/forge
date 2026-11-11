import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  use: {
    baseURL: "http://127.0.0.1:4188",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "phone-light",
      use: { viewport: { width: 390, height: 844 }, colorScheme: "light" },
    },
    {
      name: "tablet-dark",
      use: {
        viewport: { width: 768, height: 900 },
        colorScheme: "dark",
        reducedMotion: "reduce",
      },
    },
    {
      name: "desktop-light",
      use: { viewport: { width: 1440, height: 900 }, colorScheme: "light" },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 4188 --strictPort",
    url: "http://127.0.0.1:4188",
    reuseExistingServer: false,
  },
});
