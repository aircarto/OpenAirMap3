import { test, expect } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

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
  const quarterHour = controls.locator('[data-time-step="quartHeure"]');
  const hour = controls.locator('[data-time-step="heure"]');
  await quarterHour.click();
  await expect(quarterHour).toHaveAttribute("data-state", "on");
  await expect(quarterHour).toBeEnabled({ timeout: 60000 });

  await panel.getByTestId("expert-menu-trigger").click();
  const modeling = page.getByTestId("expert-menu-modeling");
  await expect(modeling).not.toHaveAttribute("data-disabled");
  await modeling.click();

  const notice = controls.getByTestId("chart-time-notice");
  await expect(notice).toBeVisible();
  await expect(hour).toHaveAttribute("data-state", "on");

  // Annuler revient au 15 min, et la modélisation se retire d'elle-même.
  await expect(hour).toBeEnabled({ timeout: 60000 });
  await notice.getByTestId("chart-time-notice-undo").click();
  await expect(quarterHour).toHaveAttribute("data-state", "on");
  await page.keyboard.press("Escape");
  await expect(panel.getByTestId("expert-menu-trigger")).not.toContainText("1");
});
