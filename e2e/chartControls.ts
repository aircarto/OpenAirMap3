import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Menus Période et Valeurs, au-dessus du graphique des panneaux. Leur contenu
 * est rendu dans un portail : on le cherche dans la page, pas dans le panneau.
 */

export const valuesTrigger = (panel: Locator): Locator =>
  panel.getByTestId("chart-values-trigger");

export const periodTrigger = (panel: Locator): Locator =>
  panel.getByTestId("chart-period-trigger");

/** Ouvre le menu Valeurs et renvoie ses choix (`data-time-step`). */
export async function openValuesMenu(
  page: Page,
  panel: Locator,
  timeout = 60000
): Promise<Locator> {
  const trigger = valuesTrigger(panel);
  await expect(trigger).toBeEnabled({ timeout });
  await trigger.click();
  const menu = page.getByTestId("chart-values-menu");
  await expect(menu).toBeVisible();
  return menu.locator("[data-time-step]");
}

/** Choisit des valeurs (pas de temps) dans le menu Valeurs. */
export async function chooseTimeStep(
  page: Page,
  panel: Locator,
  step: string,
  timeout = 60000
): Promise<void> {
  await openValuesMenu(page, panel, timeout);
  await page
    .getByTestId("chart-values-menu")
    .locator(`[data-time-step="${step}"]`)
    .click();
  await expect(page.getByTestId("chart-values-menu")).toHaveCount(0);
}

/** Choisit une période rapide dans le menu Période. */
export async function choosePeriod(
  page: Page,
  panel: Locator,
  preset: "3h" | "24h" | "7d" | "30d" | "90d" | "365d",
  timeout = 60000
): Promise<void> {
  const trigger = periodTrigger(panel);
  await expect(trigger).toBeEnabled({ timeout });
  await trigger.click();
  const menu = page.getByTestId("chart-period-menu");
  await menu.locator(`[data-period="${preset}"]`).click();
  await expect(menu).toHaveCount(0);
}
