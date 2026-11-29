import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:55434",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 55434",
    url: "http://127.0.0.1:55434/propiedades",
    reuseExistingServer: false,
  },
});
