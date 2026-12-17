import { test, expect, type Page } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

/**
 * Portable 15,6" : 1920×1080 mis à l'échelle à 125 % par Windows, soit environ
 * 1536×732 px utiles dans le navigateur.
 *
 * La régression que ces tests attrapent : panneau ouvert, la TimeBar affichait
 * tous ses libellés d'après la largeur de l'ÉCRAN, et le curseur tombait à 0 px.
 */

const PANELS = [
  "station-side-panel",
  "micro-side-panel",
  "nebuleair-side-panel",
  "sensorcommunity-side-panel",
  "purpleair-side-panel",
]
  .map((id) => `[data-testid="${id}"]`)
  .join(", ");

const openPanel = async (
  page: Page,
  width: number,
  height: number,
  localePrefix = ""
) => {
  await seedToursCompleted(page);
  await page.setViewportSize({ width, height });
  await page.goto(`${localePrefix}${appUrl()}`);

  const marker = page.locator(".custom-marker-container").first();
  try {
    await expect(marker).toBeVisible({ timeout: 25000 });
  } catch {
    test.skip(true, "Aucun marqueur affiché (API vide ou lente)");
  }

  // Clic et ouverture réessayés ensemble : un poll de données peut détacher le
  // marqueur entre les deux (cf. panel-scroll.spec.ts).
  const panel = page.locator(PANELS).first();
  await expect(async () => {
    await marker.click({ force: true });
    await expect(panel).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 40000 });

  // Au-delà de la transition de --dur-panel (300 ms)
  await page.waitForTimeout(600);
  return (await panel.boundingBox())!.width;
};

const sliderWidth = async (page: Page): Promise<number> =>
  (await page.getByTestId("map-timebar-slider").boundingBox())?.width ?? 0;

const timeBarOverflow = (page: Page): Promise<number> =>
  page
    .getByTestId("map-timebar")
    .evaluate((el) => el.scrollWidth - el.clientWidth);

/** Nombre de lignes occupées par les paliers de la légende. */
const legendRows = (page: Page): Promise<number> =>
  page
    .locator('[data-tour="global-legend"] .group')
    .evaluateAll(
      (items) =>
        new Set(items.map((el) => Math.round(el.getBoundingClientRect().top)))
          .size
    );

test.describe("Mise en page selon l'écran, panneau ouvert", () => {
  // Marqueurs venus des API live : jusqu'à 25 s d'attente.
  test.describe.configure({ timeout: 90_000 });

  test("portable 15,6\" : le curseur garde de la place", async ({ page }) => {
    const panelWidth = await openPanel(page, 1536, 732);

    expect(Math.round(panelWidth)).toBe(576);
    expect(await sliderWidth(page)).toBeGreaterThanOrEqual(200);
    expect(await timeBarOverflow(page)).toBeLessThanOrEqual(0);
    expect(await legendRows(page)).toBe(1);

    // Le secondaire cède la place, le créneau courant reste lisible.
    await expect(page.getByTestId("map-timebar-badge")).toBeHidden();
    await expect(page.getByTestId("map-timebar-bound-start")).toBeHidden();
    await expect(page.getByTestId("map-timebar-label")).toBeVisible();
  });

  // Les langues aux libellés les plus longs : légende courte la plus large en
  // allemand, légende complète la plus large en italien.
  for (const locale of ["de", "it"]) {
    test(`portable 15,6" en ${locale} : rien ne déborde`, async ({ page }) => {
      await openPanel(page, 1536, 732, `/${locale}`);

      expect(await sliderWidth(page)).toBeGreaterThanOrEqual(200);
      expect(await timeBarOverflow(page)).toBeLessThanOrEqual(0);
      expect(await legendRows(page)).toBe(1);
    });
  }

  test("police du navigateur agrandie à 20 px : les seuils suivent", async ({
    page,
  }) => {
    await openPanel(page, 1536, 732);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "20px";
    });
    await page.waitForTimeout(600);

    expect(await sliderWidth(page)).toBeGreaterThanOrEqual(150);
    expect(await timeBarOverflow(page)).toBeLessThanOrEqual(0);
    // Le rail grandit avec la police : il ne doit pas atteindre la boussole.
    const rail = (await page.getByTestId("map-control-rail").boundingBox())!;
    const compass = (await page.getByTestId("north-arrow").boundingBox())!;
    expect(rail.y + rail.height).toBeLessThan(compass.y);
  });

  test("écran 1920 : panneau à 720 px et TimeBar complète", async ({
    page,
  }) => {
    const panelWidth = await openPanel(page, 1920, 943);

    expect(Math.round(panelWidth)).toBe(720);
    expect(await sliderWidth(page)).toBeGreaterThanOrEqual(200);
    expect(await timeBarOverflow(page)).toBeLessThanOrEqual(0);
    expect(await legendRows(page)).toBe(1);
    await expect(page.getByTestId("map-timebar-badge")).toBeVisible();
    await expect(page.getByTestId("map-timebar-bound-start")).toBeVisible();
  });
});
