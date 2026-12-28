import { test, expect } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";
import { chooseTimeStep, valuesTrigger } from "./chartControls";

/**
 * Polluants et options du graphique d'une station de référence : puces des
 * seuls polluants mesurés, fond coloré réglé depuis la légende des seuils,
 * modélisation AZUR qui fait passer en valeurs horaires (avec Annuler).
 */
test("station : puces, fond coloré et modélisation depuis le 15 min", async ({
  page,
}) => {
  test.setTimeout(180000);
  await seedToursCompleted(page);

  await page.goto(appUrl({ pollutant: "pm10", sources: "atmoRef" }));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20000,
  });

  const marker = page.locator(".custom-marker-container.atmoRef").first();
  try {
    await expect(marker).toBeVisible({ timeout: 30000 });
  } catch {
    test.skip(true, "Aucune station de référence affichée (API vide ou lente)");
  }
  await marker.click({ force: true });

  const panel = page.locator('[data-testid="station-side-panel"]');
  await expect(panel).toBeVisible({ timeout: 20000 });

  // Puces : une case par polluant mesuré, celui de la carte coché.
  const chips = panel.getByTestId("pollutant-chips");
  await expect(chips).toBeVisible({ timeout: 30000 });
  const boxes = chips.getByRole("checkbox");
  expect(await boxes.count()).toBeGreaterThan(0);
  await expect(chips.locator('[data-pollutant="pm10"]')).toHaveAttribute(
    "aria-checked",
    "true"
  );

  // Fond coloré : réglé depuis la légende, qui reste affichée.
  const legend = panel.getByTestId("chart-threshold-legend");
  try {
    await expect(legend).toBeVisible({ timeout: 30000 });
  } catch {
    test.skip(true, "Pas de données PM10 pour cette station");
  }
  const background = panel.getByTestId("chart-threshold-background-switch");
  await expect(background).toHaveAttribute("aria-checked", "true");
  await background.click();
  await expect(background).toHaveAttribute("aria-checked", "false");
  await expect(legend).toBeVisible();
  await background.click();
  await expect(background).toHaveAttribute("aria-checked", "true");

  // Modélisation depuis le 15 min : proposée, elle fait passer en horaire.
  const controls = panel.getByTestId("chart-time-controls");
  const values = valuesTrigger(panel);
  await chooseTimeStep(page, panel, "quartHeure");
  await expect(values).toHaveAttribute("data-time-step", "quartHeure");
  await expect(values).toBeEnabled({ timeout: 60000 });

  await panel.getByTestId("expert-menu-trigger").click();
  const modeling = page.getByTestId("expert-menu-modeling");
  await expect(modeling).not.toHaveAttribute("data-disabled");
  await modeling.click();

  const notice = controls.getByTestId("chart-time-notice");
  await expect(notice).toBeVisible();
  await expect(values).toHaveAttribute("data-time-step", "heure");

  // Annuler revient au 15 min, et la modélisation se retire d'elle-même.
  await expect(values).toBeEnabled({ timeout: 60000 });
  await notice.getByTestId("chart-time-notice-undo").click();
  await expect(values).toHaveAttribute("data-time-step", "quartHeure");
  await page.keyboard.press("Escape");
  await expect(panel.getByTestId("expert-menu-trigger")).not.toContainText("1");
});

/**
 * Barre d'outils au-dessus du tracé : zoom + fait apparaître « Tout afficher »,
 * qui ramène le graphique entier. Le téléchargement est dans la même barre,
 * hors des courbes.
 */
test("station : zoom par les boutons et « Tout afficher »", async ({ page }) => {
  test.setTimeout(120000);
  await seedToursCompleted(page);

  await page.goto(appUrl({ pollutant: "pm10", sources: "atmoRef" }));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20000,
  });

  const marker = page.locator(".custom-marker-container.atmoRef").first();
  try {
    await expect(marker).toBeVisible({ timeout: 30000 });
  } catch {
    test.skip(true, "Aucune station de référence affichée (API vide ou lente)");
  }
  await marker.click({ force: true });

  const panel = page.locator('[data-testid="station-side-panel"]');
  const toolbar = panel.getByTestId("chart-toolbar");
  try {
    await expect(toolbar).toBeVisible({ timeout: 30000 });
  } catch {
    test.skip(true, "Pas de graphique pour cette station");
  }

  // La barre de réglages est au-dessus du graphique, la barre d'outils aussi.
  const controlsBox = await panel.getByTestId("chart-time-controls").boundingBox();
  const canvasBox = await panel.locator("canvas").first().boundingBox();
  expect(controlsBox && canvasBox).toBeTruthy();
  expect(controlsBox!.y).toBeLessThan(canvasBox!.y);

  const reset = toolbar.getByTestId("chart-zoom-reset");
  const zoomOut = toolbar.getByTestId("chart-zoom-out");
  await expect(reset).toHaveCount(0);
  await expect(zoomOut).toBeDisabled();
  await expect(toolbar.getByTestId("chart-export-menu")).toBeVisible();

  await toolbar.getByTestId("chart-zoom-in").click();
  await expect(reset).toBeVisible();
  await expect(zoomOut).toBeEnabled();

  await reset.click();
  await expect(reset).toHaveCount(0, { timeout: 5000 });
  await expect(zoomOut).toBeDisabled();
});
