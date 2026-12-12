import { loadEnv } from "vite";
import { resolve } from "node:path";
import { siteBase, writeStaticSite } from "./scripts/static-site";
import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
export default defineConfig(({ mode }) => {
  const settings = {
    ...loadEnv(mode, process.cwd(), "FORGE_"),
    ...process.env,
  };
  return {
    base: siteBase(settings.FORGE_SITE_BASE || "/"),
    plugins: [
      {
        name: "github-pages-output",
        closeBundle() {
          writeStaticSite({
            directory: resolve("dist"),
            source: settings.FORGE_RELEASE_SOURCE,
            releaseDirectory: settings.FORGE_RELEASE_DIRECTORY,
          });
        },
      },
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (id.includes("@xyflow") || id.includes("d3-")) return "diagrams";
            if (id.includes("radix")) return "ui-primitives";
            return "vendor";
          },
        },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test-setup.ts"],
      exclude: [...configDefaults.exclude, "e2e/**"],
    },
  };
});
