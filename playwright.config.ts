import { defineConfig, devices } from "@playwright/test";

// Port du serveur testé : PLAYWRIGHT_PORT quand le 3000 est déjà pris.
const port = process.env.PLAYWRIGHT_PORT ?? "3000";
const baseURL = `http://localhost:${port}`;

/**
 * Configuration Playwright pour les tests E2E (serveur Next.js).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Chromium dessine la carte sans GPU et occupe déjà près de deux cœurs : avec
  // deux workers, 18 % de temps gagné mais des échecs dus à la charge.
  workers: 1,
  reporter: "html",
  use: {
    baseURL,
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
    command: `npx next dev -H 0.0.0.0 -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
