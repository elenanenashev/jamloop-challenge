import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;

// One test-data seed per run (tests/data/random.ts). The runner evaluates this config
// first and workers inherit the env, so they all share the seed. Replay: TEST_SEED=<seed>.
if (!process.env.TEST_SEED) {
  process.env.TEST_SEED = String(Math.floor(Math.random() * 2 ** 32));
  console.log(`Test data seed: TEST_SEED=${process.env.TEST_SEED}`);
}

export default defineConfig({
  testDir: "./tests/specs",
  // Tests are independent and each creates its own uniquely named data, so run them in parallel.
  fullyParallel: true,
  retries: isCI ? 2 : 0,
  // HTML report opens after a failed local run; never in CI, where its server would block the job.
  reporter: [["list"], ["html", { open: isCI ? "never" : "on-failure" }]],
  // Next dev compiles each route on first hit, so give assertions some headroom.
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3000",
    // No `headless` setting: Playwright's default is headless everywhere; add --headed to watch.
    // Keep a trace for every failed test, even with --retries=0.
    trace: "retain-on-failure",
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
