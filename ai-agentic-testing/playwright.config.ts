import { defineConfig, devices } from "@playwright/test";
import * as dotenv from "dotenv";

dotenv.config();

const baseURL = process.env.ODOO_URL ?? "http://localhost:8069";

export default defineConfig({
  testDir: "./tests",
  // Agentic runs make several Claude round-trips (snapshot -> decide ->
  // act, repeated per step) on top of the normal UI latency -- a single
  // run legitimately takes longer than a scripted test.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
