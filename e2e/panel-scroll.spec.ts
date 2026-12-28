import { test, expect, type Page } from "@playwright/test";
import { seedToursCompleted } from "./tourSetup";
import { appUrl } from "./appUrl";

/**
 * Un panneau latéral défile DANS sa propre zone ; il ne rend jamais la page
 * entière défilante.
 *
 * La régression que ce test attrape : `flex-1` laisse le `min-height: auto` par
 * défaut des éléments flex, donc <main> peut dépasser sa part de la colonne
 * `h-screen` et la zone de contenu refuse de se réduire sous la hauteur de son
 * contenu. Un panneau plus haut que le viewport faisait alors défiler toute la
 * SPA. Corrigé par `min-h-0` sur <main>, sur la coquille et sur sa zone
 * défilante — un `h-[calc(100vh-…)]` en dur ne ferait que le masquer.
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

const geometry = (page: Page) =>
  page.evaluate((sel) => {
    const panel = document.querySelector(sel) as HTMLElement | null;
    const body = panel?.querySelector(".overflow-y-auto") as HTMLElement | null;
    const main = document.querySelector("main") as HTMLElement | null;
    const doc = document.documentElement;
    return {
      pageScrollable: doc.scrollHeight > doc.clientHeight + 1,
      mainH: Math.round(main?.getBoundingClientRect().height ?? 0),
      viewportH: doc.clientHeight,
      bodyAreaH: Math.round(body?.getBoundingClientRect().height ?? 0),
      bodyAreaScrollH: body?.scrollHeight ?? 0,
    };
  }, PANELS);

// Attentes cumulées au-delà des 30 s par défaut : chargement de la carte, puis
// marqueurs venus des API live (jusqu'à 25 s). À ramener au défaut une fois
// les sources de données simulées.
test.describe.configure({ timeout: 90_000 });

for (const { name, width, height } of [
  { name: "bureau", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 780 },
]) {
  test(`panneau ouvert (${name}) : la page ne défile pas`, async ({ page }) => {
    await seedToursCompleted(page);
    await page.setViewportSize({ width, height });
    await page.goto(appUrl());
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15000,
    });

    const marker = page.locator(".custom-marker-container").first();
    try {
      await expect(marker).toBeVisible({ timeout: 25000 });
    } catch {
      test.skip(true, "Aucun marqueur affiché (API vide ou lente)");
    }

    const panel = page.locator(PANELS).first();

    // Clic et ouverture réessayés ensemble : un poll de données re-rend les
    // marqueurs, et le nôtre peut se détacher du DOM entre l'assertion de
    // visibilité et le clic — « element was detached from the DOM, retrying »,
    // puis échec sur le remplaçant pas encore visible. `force` n'y change rien,
    // il ne lève que les vérifications d'actionnabilité. Réessayer l'ensemble
    // jusqu'à ce que le panneau soit là est le seul point stable.
    await expect(async () => {
      await page.locator(".custom-marker-container").first().click({
        force: true,
      });
      await expect(panel).toBeVisible({ timeout: 5000 });
    }).toPass({ timeout: 40000 });

    await page.waitForTimeout(2500);

    const g = await geometry(page);
    expect(g.pageScrollable, "la page entière est devenue défilante").toBe(false);
    expect(g.mainH, "<main> dépasse le viewport").toBeLessThanOrEqual(
      g.viewportH
    );

    // La molette sur le panneau ne doit pas emporter la page.
    const box = (await panel.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(400);
    expect(
      await page.evaluate(() => window.scrollY),
      "la molette sur le panneau a fait défiler la SPA"
    ).toBe(0);

    // Et quand le contenu dépasse, c'est la zone du panneau qui l'absorbe.
    // Vérifié par programme : la molette au-dessus du graphique a son propre
    // test, plus bas.
    if (g.bodyAreaScrollH > g.bodyAreaH + 1) {
      const scrolled = await page.evaluate((sel) => {
        const body = document
          .querySelector(sel)
          ?.querySelector(".overflow-y-auto") as HTMLElement | null;
        if (!body) return null;
        body.scrollTop = 200;
        return body.scrollTop;
      }, PANELS);
      expect(scrolled, "la zone de contenu du panneau ne défile pas").toBeGreaterThan(0);
    }
  });
}

/**
 * La molette au-dessus du graphique fait défiler le panneau au lieu de zoomer
 * (useCtrlWheelZoom) ; une indication rappelle que Ctrl + molette zoome.
 * Avant, amCharts consommait l'événement : le pointeur qui passait sur le
 * graphique bloquait le défilement du panneau.
 */
test("molette sur le graphique : le panneau défile, le graphique ne zoome pas", async ({
  page,
}) => {
  await seedToursCompleted(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(appUrl());
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 15000,
  });

  const marker = page.locator(".custom-marker-container").first();
  try {
    await expect(marker).toBeVisible({ timeout: 25000 });
  } catch {
    test.skip(true, "Aucun marqueur affiché (API vide ou lente)");
  }

  const panel = page.locator(PANELS).first();
  await expect(async () => {
    await page.locator(".custom-marker-container").first().click({
      force: true,
    });
    await expect(panel).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 40000 });

  try {
    await expect(panel.locator("canvas").first()).toBeAttached({
      timeout: 30000,
    });
  } catch {
    test.skip(true, "Pas de graphique dans ce panneau (ou pas de mesures)");
  }
  const hint = panel.getByTestId("chart-wheel-hint");
  await expect(hint).toBeAttached();

  const body = panel.locator(".overflow-y-auto").first();
  const scrollable = await body.evaluate(
    (el) => el.scrollHeight > el.clientHeight + 1
  );
  await body.evaluate((el) => {
    el.scrollTop = 0;
  });
  // Le graphique occupe la zone de l'indication (inset-0).
  await hint.scrollIntoViewIfNeeded();
  const startTop = await body.evaluate((el) => el.scrollTop);
  const box = (await hint.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);

  await expect(hint).toHaveCSS("opacity", "1");
  if (scrollable) {
    await expect
      .poll(() => body.evaluate((el) => el.scrollTop), {
        message: "la molette sur le graphique n'a pas fait défiler le panneau",
      })
      .toBeGreaterThan(startTop);
  }
});
