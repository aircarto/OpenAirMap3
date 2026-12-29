import { test, expect } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

/**
 * Les contrôles vivent dans le rail flottant de la carte, plus dans un header.
 *
 * Les sélecteurs passent par des `data-testid` : la version précédente ciblait
 * `page.locator("header").getByRole("button").filter({ hasText: /pm|scan|heure|…/i })`,
 * ce qui couplait les tests à la fois à la structure du DOM et aux traductions
 * françaises — deux filtres se recouvraient même entre eux (« heure » et « jour »
 * matchaient le polluant comme le pas de temps).
 */
test.describe("Contrôles du rail de carte", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page }) => {
    await seedToursCompleted(page);
    await page.goto(appUrl());
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("map-control-rail")).toBeVisible();
  });

  /**
   * Le rôle attendu fait partie du contrat : un choix simple est un `menu`, un
   * panneau à contenu saisissable est un `dialog` (Radix Popover). Le menu
   * Sources est passé au second parce qu'un `DropdownMenuCheckboxItem` ferme le
   * menu à chaque cochage — inacceptable pour un choix multiple.
   */
  const menuTriggers = [
    ["polluant", "rail-pollutant-trigger", "menu"],
    ["sources", "rail-sources-trigger", "dialog"],
    ["pas de temps", "rail-timestep-trigger", "menu"],
  ] as const;

  for (const [label, testId, role] of menuTriggers) {
    test(`menu ${label} : ouverture et fermeture`, async ({ page }) => {
      const trigger = page.getByTestId(testId);
      if (await trigger.isDisabled()) {
        test.skip(true, `Contrôle ${label} indisponible pour cet état`);
      }
      // Le déclencheur doit annoncer le type de surface qu'il ouvre. Un
      // `aria-haspopup` codé en dur côté rail écraserait la valeur posée par
      // Radix, `RailItem` diffusant ses props en dernier.
      await expect(trigger).toHaveAttribute("aria-haspopup", role);

      await trigger.click();
      await expect(page.getByRole(role)).toBeVisible({ timeout: 5000 });
      await page.keyboard.press("Escape");
      await expect(page.getByRole(role)).not.toBeVisible();
      await expect(trigger).toBeFocused();
    });
  }

  test("menu sources : cocher deux sources sans que le menu se referme", async ({
    page,
  }) => {
    await page.getByTestId("rail-sources-trigger").click();
    const flyout = page.getByTestId("sources-flyout");
    await expect(flyout).toBeVisible({ timeout: 5000 });

    // AtmoRef et AtmoMicro sont compatibles avec le pas de temps par défaut :
    // les décocher puis recocher exerce deux bascules effectives, là où une
    // source incompatible serait refusée par la garde de compatibilité.
    const atmoRef = flyout.getByTestId("source-atmoRef");
    const atmoMicro = flyout.getByTestId("source-atmoMicro");

    await atmoRef.click();
    await expect(flyout).toBeVisible();
    await expect(atmoRef).toHaveAttribute("aria-checked", "false");

    await atmoMicro.click();
    await expect(flyout).toBeVisible();
    await expect(atmoMicro).toHaveAttribute("aria-checked", "false");

    await atmoRef.click();
    await expect(atmoRef).toHaveAttribute("aria-checked", "true");
  });

  test("menu sources : la case « Sources principales » pilote ses deux sources", async ({
    page,
  }) => {
    await page.getByTestId("rail-sources-trigger").click();
    const fixed = page.getByTestId("sources-section-fixed");
    const groupAll = fixed.getByTestId("sources-group-main-all");
    const atmoRef = fixed.getByTestId("source-atmoRef");
    const atmoMicro = fixed.getByTestId("source-atmoMicro");

    await expect(groupAll).toHaveAttribute("aria-checked", "true");

    await groupAll.click();
    await expect(groupAll).toHaveAttribute("aria-checked", "false");
    await expect(atmoRef).toHaveAttribute("aria-checked", "false");
    await expect(atmoMicro).toHaveAttribute("aria-checked", "false");

    await groupAll.click();
    await expect(groupAll).toHaveAttribute("aria-checked", "true");

    await atmoRef.click();
    await expect(groupAll).toHaveAttribute("aria-checked", "mixed");
  });

  test("menu sources : le groupe communautaire annonce son état mixte", async ({
    page,
  }) => {
    await page.getByTestId("rail-sources-trigger").click();
    const flyout = page.getByTestId("sources-flyout");
    await expect(flyout).toBeVisible({ timeout: 5000 });

    const groupAll = flyout.getByTestId("sources-group-communautaire-all");

    // Par défaut seul NebuleAir est activé sur les trois du périmètre. L'ancienne
    // implémentation posait `data-state="indeterminate"` en impératif tout en
    // laissant `aria-checked="false"` : un lecteur d'écran annonçait « non
    // coché » sur un groupe partiellement sélectionné.
    await expect(groupAll).toHaveAttribute("aria-checked", "mixed");
    await expect(groupAll).toHaveAttribute("data-state", "indeterminate");

    await groupAll.click();
    await expect(groupAll).toHaveAttribute("aria-checked", "true");

    await groupAll.click();
    await expect(groupAll).toHaveAttribute("aria-checked", "false");
  });

  test("menu sources : un seul arrêt de tabulation dans le flyout", async ({
    page,
  }) => {
    await page.getByTestId("rail-sources-trigger").click();
    const flyout = page.getByTestId("sources-flyout");
    await expect(flyout).toBeVisible({ timeout: 5000 });

    // Le tout-cocher était un `<div role="button" tabIndex={0}>` enveloppant un
    // vrai `role="checkbox"` : deux éléments interactifs imbriqués. Il ne doit
    // plus rester que des cases.
    const nested = await flyout.evaluate(
      (el) => el.querySelectorAll('[role="button"] [role="checkbox"]').length
    );
    expect(nested, "un role=checkbox imbriqué dans un role=button").toBe(0);
  });

  test("fond de carte : panneau ouvert, cliquable et fonctionnel", async ({
    page,
  }) => {
    const trigger = page.getByTestId("rail-basemap-trigger");
    await trigger.click();

    const panel = page.locator("[data-radix-popper-content-wrapper]");
    await expect(panel).toBeVisible({ timeout: 5000 });

    // `toBeVisible` ne détecte PAS le rognage par l'overflow d'un ancêtre : la
    // première version de ce test passait alors que le panneau, rendu à
    // l'intérieur de la zone défilante du rail, était entièrement invisible et
    // recevait ses clics sur la carte. On vérifie donc le test de survol réel.
    const hitsPanel = await panel.evaluate((el) => {
      const inner = el.firstElementChild as HTMLElement;
      const r = inner.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 30);
      return inner.contains(hit);
    });
    expect(hitsPanel).toBe(true);

    // Et surtout : choisir un fond change effectivement le fond de carte. Les
    // styles de fond vivent dans le dépliant « Fond de carte », replié par défaut.
    const labelBefore = await trigger.getAttribute("aria-label");
    await page.getByTestId("basemap-group-basemap").click();
    await panel.getByRole("button", { name: /satellite/i }).first().click();
    await expect(trigger).not.toHaveAttribute("aria-label", labelBefore!);
    // Le panneau reste ouvert : le choix vit dans un sous-menu, et l'utilisateur
    // peut enchaîner avec un calque sans rouvrir (cf. handleLayerSelect).
    await expect(panel).toBeVisible();

    // Le chrome s'opacifie sur imagerie sombre, sans basculer de thème
    await expect(page.locator("#main-content")).toHaveAttribute(
      "data-basemap",
      "satellite"
    );
  });

  test("fond de carte : une bascule de calque garde le panneau ouvert", async ({
    page,
  }) => {
    await page.getByTestId("rail-basemap-trigger").click();
    const panel = page.locator("[data-radix-popper-content-wrapper]");
    await expect(panel).toBeVisible({ timeout: 5000 });

    // Le découpage communal est dans le dépliant « Fond de carte », replié par
    // défaut. L'ancienne version sautait le test quand elle ne trouvait pas le
    // bouton, ce qui arrivait toujours depuis l'introduction du dépliant.
    await page.getByTestId("basemap-group-basemap").click();
    const layerToggle = panel
      .getByRole("button", { name: /communal|découpage/i })
      .first();
    await expect(layerToggle).toBeVisible();
    await layerToggle.click();
    // Un calque n'est pas un choix exclusif : le panneau doit rester ouvert pour
    // permettre d'en activer plusieurs.
    await expect(panel).toBeVisible();
  });

  test("fond de carte : sous-menus modélisation et incendie", async ({ page }) => {
    await page.getByTestId("rail-basemap-trigger").click();
    const panel = page.locator("[data-radix-popper-content-wrapper]");
    await expect(panel).toBeVisible({ timeout: 5000 });

    // La modélisation n'est plus un item du rail : elle vit dans ce panneau.
    await expect(page.getByTestId("rail-modeling-trigger")).toHaveCount(0);

    // Le nombre de dépliants varie : Trafic et Zones n'apparaissent que si leurs
    // couches sont disponibles. On vise donc ceux du scénario par leur testid.
    const modeling = page.getByTestId("basemap-group-modeling");
    const fire = page.getByTestId("basemap-group-fire");
    await expect(modeling).toBeVisible();
    await expect(fire).toBeVisible();

    // Tous repliés par défaut, et chaque en-tête pilote une région identifiée
    const disclosures = panel.locator("button[aria-expanded]");
    const total = await disclosures.count();
    expect(total).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < total; i++) {
      await expect(disclosures.nth(i)).toHaveAttribute("aria-expanded", "false");
      await expect(disclosures.nth(i)).toHaveAttribute("aria-controls", /.+/);
    }

    // Modélisation : déplier, choisir une couche, le panneau reste ouvert
    await modeling.click();
    await expect(modeling).toHaveAttribute("aria-expanded", "true");

    const options = page.locator('[data-testid="modeling-inline"] button');
    const count = await options.count();
    if (count === 0) {
      test.skip(true, "Modélisation indisponible pour ce pas de temps");
    }
    const wind = options.last();
    await wind.click();
    await expect(wind).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toBeVisible();

    // Recliquer l'option active la désélectionne
    await wind.click();
    await expect(wind).toHaveAttribute("aria-pressed", "false");

    // Incendie : déplier expose les couches EFFIS
    await fire.click();
    await expect(fire).toHaveAttribute("aria-expanded", "true");
    await expect(
      panel.getByRole("button", { name: /hotspots|chaleur/i }).first()
    ).toBeVisible();
  });

  test("TimeBar visible au pas horaire", async ({ page }) => {
    const timebar = page.getByTestId("map-timebar");
    await expect(timebar).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId("map-timebar-now")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(page.getByTestId("map-timebar-slider")).toBeVisible();
  });

  test("TimeBar masquée au pas Scan", async ({ page }) => {
    await page.getByTestId("rail-timestep-trigger").click();
    await page.getByRole("menuitemradio", { name: /scan/i }).click();
    await expect(page.getByTestId("map-timebar")).toHaveCount(0);
  });

  test("clavier : flèches, extrémités et ouverture", async ({ page }) => {
    const pollutant = page.getByTestId("rail-pollutant-trigger");
    await pollutant.focus();

    // ArrowDown navigue et n'ouvre PAS le menu : Radix ouvre nativement sur cette
    // touche, le rail l'intercepte en phase de capture.
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("rail-sources-trigger")).toBeFocused();
    await expect(page.getByRole("menu")).toHaveCount(0);

    await page.keyboard.press("Home");
    await expect(pollutant).toBeFocused();

    // Sur l'axe transverse, la flèche ouvre le menu
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("menu")).toBeVisible({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await expect(pollutant).toBeFocused();
  });

  test("ArrowRight ouvre aussi les flyouts portés par un Popover", async ({
    page,
  }) => {
    // Non-régression : le rail ouvre les flyouts en émettant un keydown
    // synthétique. Cela ne fonctionne que pour DropdownMenuTrigger, qui possède
    // un onKeyDown explicite. PopoverTrigger n'a qu'un onClick, et l'activation
    // native d'un <button> exige un événement de confiance — un keydown
    // synthétique n'en est pas un. Le fond de carte est un Popover.
    const basemap = page.getByTestId("rail-basemap-trigger");
    await basemap.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("[data-radix-popper-content-wrapper]")).toBeVisible(
      { timeout: 3000 }
    );
    await page.keyboard.press("Escape");
    await expect(basemap).toBeFocused();
  });

  test("un seul arrêt de tabulation pour tout le rail", async ({ page }) => {
    const stops = await page
      .locator("[data-rail-item]")
      .evaluateAll((els) =>
        els.filter((el) => (el as HTMLElement).tabIndex === 0).length
      );
    expect(stops).toBe(1);
  });
});
