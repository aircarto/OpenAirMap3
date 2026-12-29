import { test, expect, type Page } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

/**
 * « Afficher les capteurs muets » voyage dans l'URL : un lien partagé restitue la
 * case de l'expéditeur, sans modifier la préférence enregistrée du destinataire.
 */
const STORAGE_KEY = "openairmap-show-silent-sensors";

const openMenu = async (page: Page, url: string) => {
  await seedToursCompleted(page);
  await page.goto(url);
  await page.getByTestId("rail-sources-trigger").click({ timeout: 15000 });
  const checkbox = page.getByTestId("show-silent-sensors");
  await expect(checkbox).toBeVisible();
  return checkbox;
};

const storedPreference = (page: Page) =>
  page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);

test.describe("Capteurs muets dans l'URL", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("la case ajoute puis retire le paramètre", async ({ page }) => {
    const checkbox = await openMenu(page, appUrl());
    await expect(checkbox).toHaveAttribute("aria-checked", "false");

    await checkbox.click();
    await expect(page).toHaveURL(/[?&]silentSensors=1/);

    await checkbox.click();
    await expect(page).not.toHaveURL(/silentSensors/);
  });

  test("un lien avec le paramètre coche la case sans l'enregistrer", async ({
    page,
  }) => {
    const checkbox = await openMenu(page, appUrl({ silentSensors: "1" }));
    await expect(checkbox).toHaveAttribute("aria-checked", "true");
    expect(await storedPreference(page)).toBeNull();
  });

  test("un lien sans le paramètre l'emporte sur la préférence", async ({
    page,
  }) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, "shown"),
      STORAGE_KEY
    );
    const checkbox = await openMenu(page, appUrl());
    await expect(checkbox).toHaveAttribute("aria-checked", "false");
    expect(await storedPreference(page)).toBe("shown");
  });
});
