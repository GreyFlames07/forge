import { modelPlugin } from "./server/model-plugin";
import { defineConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "test" ? [] : [modelPlugin()])],
  build: { outDir: "dist" },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    headers: {
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
    },
    fs: {
      allow: [fileURLToPath(new URL(".", import.meta.url))],
    },
  },
  // Each jsdom file creates a browser-like environment. Bound local and CI work
  // rather than spawning one process per host core and timing out typing journeys.
  test: { maxWorkers: 1, include: ["src/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
}));
