import { staticHeaders } from "./server/browser-security";
import { loadEnv } from "vite";
import { assertPublishableKey } from "./server/config";
import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY)
    assertPublishableKey(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  return {
    server: {
      proxy: {
        "/api": "http://127.0.0.1:4175",
        "/oauth": "http://127.0.0.1:4175",
        "/healthz": "http://127.0.0.1:4175",
        "/readyz": "http://127.0.0.1:4175",
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "static-security-headers",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "_headers",
            source: staticHeaders(env.VITE_SUPABASE_URL),
          });
        },
      },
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
