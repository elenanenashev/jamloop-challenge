import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests/specs",
  retries: isCI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  // Next dev compiles each route on first hit, so give assertions some headroom.
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3000",
    headless: isCI,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "setup",
      testDir: "./tests/setup",
      testMatch: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    // Firefox / WebKit projects go here later, e.g.
    // { name: "firefox", use: { ...devices["Desktop Firefox"] }, dependencies: ["setup"] },
    // { name: "webkit", use: { ...devices["Desktop Safari"] }, dependencies: ["setup"] },
    // Note: the session cookie is set with `secure: true`; check those engines accept it over http://localhost.
  ],
  // Fresh server per run = fresh in-memory mock DB.
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
