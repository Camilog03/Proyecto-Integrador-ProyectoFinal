import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://127.0.0.1:4310" },
  webServer: {
    command: "npx vite --mode demo --host 127.0.0.1 --port 4310 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4310",
    reuseExistingServer: !process.env.CI,
  },
  workers: 1,
});
