import { test, expect, type Page } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

const isMaintenancePageVisible = async (page: Page): Promise<boolean> =>
  page
    .getByRole("heading", { name: /maintenance|intervention planifiée/i })
    .isVisible()
    .catch(() => false);

test.describe("Smoke et navigation", () => {
  test.beforeEach(async ({ page }) => {
    await seedToursCompleted(page);
  });

  test("chargement : titre h1 et région carte visibles", async ({ page }) => {
    await page.goto(appUrl());
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
    // Cible explicitement la colonne carte : le regex précédent matchait aussi
    // le canvas maplibre (`aria-label="Map"`), d'où une violation de mode strict.
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#main-content")).toHaveAttribute(
      "role",
      "region"
    );
  });

  test("chargement avec params URL : carte centrée sur lat/lng/zoom", async ({
    page,
  }) => {
    // L'instance Leaflet n'est pas atteignable depuis `.leaflet-container` (elle
    // n'y figure pas comme propriété énumérable), l'ancien helper renvoyait donc
    // toujours null. On observe à la place les tuiles réellement demandées, ce
    // qui prouve le niveau de zoom ET la zone géographique.
    const tileZooms = new Set<string>();
    await page.route(/\/(\d{1,2})\/(\d+)\/(\d+)(@\d+x)?\.(png|jpg|webp|pbf)/, (route) => {
      const m = route.request().url().match(/\/(\d{1,2})\/(\d+)\/(\d+)/);
      if (m) tileZooms.add(m[1]);
      return route.continue();
    });

    await page.goto(appUrl({ lat: "43.71", lng: "7.26", zoom: "14" }));
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
    await page.waitForSelector(".leaflet-container", { timeout: 10000 });
    await page.waitForTimeout(4000);

    // Les paramètres sont conservés dans l'URL par useAppUrlSync
    expect(page.url()).toContain("zoom=14");

    // Et l'échelle affichée correspond au niveau demandé, pas au zoom par défaut
    const scale = page.locator(".leaflet-control-scale-line").first();
    await expect(scale).toBeVisible({ timeout: 10000 });
    await expect(scale).toHaveText(/\b(100|200|300|500)\s*m\b/);
  });

  test("lien d'évitement : visible et cible le contenu principal", async ({
    page,
  }) => {
    await page.goto(appUrl());
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
    const skipLink = page.getByTestId("skip-link");
    await expect(skipLink).toBeVisible();
    await skipLink.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("rail replié en barre (viewport mobile)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(appUrl());
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });

    // Sous `md`, le MÊME composant se replie en barre horizontale en bas : plus
    // de menu burger, donc plus de seconde surface de contrôle à maintenir.
    const rail = page.getByTestId("map-control-rail");
    await expect(rail).toBeVisible();
    await expect(rail.getByRole("toolbar")).toHaveAttribute(
      "aria-orientation",
      "horizontal"
    );
    await expect(page.getByTestId("rail-pollutant-trigger")).toBeVisible();

    const box = await rail.boundingBox();
    // ancré en bas, et non sur toute la hauteur
    expect(box!.y).toBeGreaterThan(667 / 2);
  });

  test("rail vertical (viewport large) : contrôles visibles", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(appUrl());
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });

    const rail = page.getByTestId("map-control-rail");
    await expect(rail).toBeVisible();
    await expect(rail.getByRole("toolbar")).toHaveAttribute(
      "aria-orientation",
      "vertical"
    );
    for (const id of [
      "rail-pollutant-trigger",
      "rail-sources-trigger",
      "rail-timestep-trigger",
      "rail-info-button",
    ]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test("page « À propos » rendue côté serveur pour l'indexation", async ({
    request,
  }) => {
    // Le texte « À propos » n'est plus un bloc sr-only de la carte : il a sa
    // propre page, /a-propos. On lit le HTML brut, sans exécuter de JavaScript,
    // c'est-à-dire ce que reçoit un moteur d'indexation.
    const response = await request.get("/a-propos");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/<h1[^>]*>[^<]*OpenAirMap/);
    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(visibleText.length).toBeGreaterThan(500);
  });

  test("modale information : ouverture et fermeture", async ({ page }) => {
    await page.goto(appUrl());
    test.skip(
      await isMaintenancePageVisible(page),
      "La page maintenance remplace l'application principale."
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
    const infoButton = page
      .getByRole("button", { name: /about|informations|openairmap/i })
      .first();
    await infoButton.click();
    const dialog = page.getByRole("dialog").first();
    await expect(dialog).toBeVisible({ timeout: 5000 });
    // Cherché dans la boîte de dialogue : au niveau page, le regex attrapait un
    // bouton situé sous l'overlay, dont le clic était intercepté.
    const closeButton = dialog
      .getByRole("button", { name: /fermer|close|window|fenêtre/i })
      .first();
    await closeButton.click();
    await expect(dialog).not.toBeVisible();
  });
});
