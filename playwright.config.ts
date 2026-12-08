import { defineConfig, devices } from "@playwright/test"

/**
 * E2E contra o app local + Supabase local com o seed (e2e/seed).
 * Nunca aponte para produção: o fixture `guardLocal` aborta se a URL do
 * Supabase do app não for 127.0.0.1.
 *
 * Subir antes de rodar:
 *   e2e/seed/run.sh                       (banco local com o seed)
 *   SEED_LOCAL_IMAGES=1 pnpm build && pnpm start -p 3100
 */
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3100"

const mobileUA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 SBE2E"

export default defineConfig({
  testDir: "./e2e/tests",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 2,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        userAgent: mobileUA,
      },
    },
    {
      name: "mobile-320",
      grep: /@small/,
      use: {
        viewport: { width: 320, height: 568 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: mobileUA,
      },
    },
    {
      name: "desktop",
      grepInvert: /@mobile-only/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
})
