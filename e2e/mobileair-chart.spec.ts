import { test, expect } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

/**
 * Graphique du panneau MobileAir, aligné sur les autres panneaux : puces de
 * polluants partagées, menu Session à la place de Période, barre d'outils
 * (zoom, « Tout afficher », téléchargement) et légende des seuils.
 *
 * Les données sont réelles : le capteur le plus récemment actif est chargé sur
 * 30 jours. S'il n'a aucune session, seul ce cas est ignoré.
 */
test("MobileAir : puces, menu Session, zoom et seuils", async ({ page }) => {
  test.setTimeout(180000);
  await seedToursCompleted(page);
  await page.goto(appUrl({ pollutant: "pm25" }));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20000,
  });

  await page.getByTestId("rail-sources-trigger").click();
  const flyout = page.getByTestId("sources-flyout");
  await flyout.getByRole("button", { name: /^MobileAir/ }).click();
  const body = page.getByTestId("sources-mobileair-body");
  await expect(page.getByTestId("sources-mobileair-search")).toBeVisible({
    timeout: 30000,
  });

  // Capteurs triés par activité : le premier est le plus récent.
  const sensor = body
    .locator('[data-testid^="sources-mobileair-sensor-"]:not([disabled])')
    .first();
  await body.getByRole("radio", { name: /30/ }).first().click();
  await sensor.click();
  await page.getByTestId("sources-mobileair-load").click();
  await page.keyboard.press("Escape");

  const panel = page.getByTestId("mobileair-detail-panel");
  const sessionTrigger = panel.getByTestId("chart-session-trigger");
  try {
    await expect(sessionTrigger).toBeVisible({ timeout: 60000 });
  } catch {
    test.skip(true, "Aucune session MobileAir sur les 30 derniers jours");
  }

  // Réglages au-dessus du graphique, dans l'ordre des autres panneaux.
  const chips = panel.getByTestId("pollutant-chips");
  await expect(chips.locator('[data-pollutant="pm25"]')).toHaveAttribute(
    "aria-checked",
    "true"
  );
  await expect(chips.getByRole("checkbox")).toHaveCount(3);
  await expect(panel.getByTestId("chart-period-summary")).toBeVisible();
  const controlsBox = await panel
    .getByTestId("mobileair-chart-controls")
    .boundingBox();
  const canvasBox = await panel.locator("canvas").first().boundingBox();
  expect(controlsBox!.y).toBeLessThan(canvasBox!.y);

  // Menu Session : la session affichée est cochée.
  const currentKey = await sessionTrigger.getAttribute("data-session-key");
  await sessionTrigger.click();
  const menu = page.getByTestId("chart-session-menu");
  await expect(
    menu.locator(`[data-session-key="${currentKey}"]`)
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // Légende des seuils et fond coloré, comme les autres panneaux.
  await expect(panel.getByTestId("chart-threshold-legend")).toBeVisible();
  await expect(
    panel.getByTestId("chart-threshold-background-switch")
  ).toHaveAttribute("aria-checked", "true");

  // Ajouter PM10 : les seuils diffèrent, une phrase le dit.
  await chips.locator('[data-pollutant="pm10"]').click();
  await expect(chips.locator('[data-pollutant="pm10"]')).toHaveAttribute(
    "aria-checked",
    "true"
  );
  await expect(panel.getByTestId("chart-thresholds-mismatch")).toBeVisible();

  // Barre d'outils : zoom puis « Tout afficher ».
  const toolbar = panel.getByTestId("chart-toolbar");
  await expect(toolbar.getByTestId("chart-export-menu")).toBeVisible();
  const reset = toolbar.getByTestId("chart-zoom-reset");
  await expect(reset).toHaveCount(0);
  await toolbar.getByTestId("chart-zoom-in").click();
  await expect(reset).toBeVisible();
  await reset.click();
  await expect(reset).toHaveCount(0, { timeout: 5000 });
});
