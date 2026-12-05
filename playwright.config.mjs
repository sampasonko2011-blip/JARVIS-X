import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  grepInvert: process.env.PROBES ? undefined : /@probe/,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit-lock-in",
      testMatch: [/lock-in-focus\.spec\.mjs$/, /webkit-control\.spec\.mjs$/],
      use: {
        ...devices["Desktop Safari"],
        ...(process.env.WK_DPR ? { deviceScaleFactor: Number(process.env.WK_DPR) } : {}),
        reducedMotion: process.env.WK_REDUCED === "1" ? "reduce" : "no-preference",
      },
    },
  ],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "python3 -m http.server 4173 --directory hq",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
