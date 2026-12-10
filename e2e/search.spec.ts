import { test, expect } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

// Réponse simulée de la Base Adresse Nationale : le test ne dépend ni du
// réseau ni de l'ordre des résultats renvoyés par api-adresse.data.gouv.fr.
const BAN_LABEL = "Rue de la République 13001 Marseille";
const banResponse = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [5.3731, 43.2984] },
      properties: { label: BAN_LABEL, type: "street" },
    },
  ],
};

test.describe("Recherche", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page }) => {
    await page.route("https://api-adresse.data.gouv.fr/search/**", (route) =>
      route.fulfill({ json: banResponse })
    );
    await seedToursCompleted(page);
    await page.goto(appUrl());
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
  });

  test("une adresse saisie apparaît en résultat et pose un repère sur la carte", async ({
    page,
  }) => {
    await page.getByRole("button", { name: /open search/i }).click();
    const searchInput = page.getByPlaceholder(/search for an address/i);
    await expect(searchInput).toBeFocused();

    const banRequest = page.waitForRequest((req) =>
      req.url().startsWith("https://api-adresse.data.gouv.fr/search/")
    );
    await searchInput.fill("rue de la république marseille");
    expect(new URL((await banRequest).url()).searchParams.get("q")).toBe(
      "rue de la république marseille"
    );

    const result = page.getByRole("button", { name: new RegExp(BAN_LABEL) });
    await expect(result).toBeVisible({ timeout: 5000 });

    // Le repère de recherche est le seul marqueur Leaflet par défaut de la carte.
    const searchPin = page.locator("img.leaflet-marker-icon[alt='Marker']");
    await expect(searchPin).toHaveCount(0);

    await result.click();

    await expect(result).toHaveCount(0);
    await expect(searchInput).toHaveValue("");
    await expect(searchPin).toHaveCount(1);
  });
});
