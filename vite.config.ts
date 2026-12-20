import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

// Spotify builds the redirect URI from the page origin, so the address must stay stable.
const server = { host: "127.0.0.1", port: 3000, strictPort: true };

export default defineConfig({
  plugins: [
    // Generates src/routeTree.gen.ts from src/routes. It must come before the React plugin.
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      quoteStyle: "double",
      semicolons: true
    }),
    react(),
    tailwindcss()
  ],
  // The same alias as `paths` in tsconfig.json.
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server,
  preview: server,
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts",
    // Playwright runs the end-to-end tests (npm run e2e).
    exclude: [...configDefaults.exclude, "e2e/**"],
    coverage: {
      provider: "v8",
      // Also list the files that no test loads.
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/testing/**", "src/setupTests.ts", "src/*.gen.ts"],
      reporter: ["text", "html"]
    }
  }
});
