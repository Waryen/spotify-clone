import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Spotify builds the redirect URI from the page origin, so the address must stay stable.
const server = { host: "127.0.0.1", port: 3000, strictPort: true };

export default defineConfig({
  plugins: [react()],
  server,
  preview: server,
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts"
  }
});
