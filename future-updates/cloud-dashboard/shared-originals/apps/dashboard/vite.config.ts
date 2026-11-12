import { hostedPolicy } from "./server/hosted-policy";
import { authPlugin } from "./server/auth-plugin";
import { loadEnv } from "vite";
import { modelPlugin } from "./server/model-plugin";
import { defineConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), authPlugin(loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "")), ...(mode === "hosted" ? [hostedPolicy()] : mode === "test" ? [] : [modelPlugin()])],
  build: { outDir: mode === "hosted" ? "dist-hosted" : "dist" },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    fs: {
      allow: [fileURLToPath(new URL(".", import.meta.url))],
    },
  },
  test: { include: ["src/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
}));
