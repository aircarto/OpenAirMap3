import { defineConfig, devices } from "@playwright/test";

/**
 * Configuration Playwright pour les tests E2E (serveur Next.js).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    // i18next suit `navigator.language` : sans locale explicite, l'app s'affiche
    // dans celle du Chromium lancé, en-US par défaut. Un `describe` qui a besoin
    // des libellés français pose `test.use({ locale: "fr-FR" })`.
    locale: "en-US",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
