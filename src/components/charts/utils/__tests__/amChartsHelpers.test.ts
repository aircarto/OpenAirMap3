import { describe, expect, it } from "vitest";
import {
  findIsolatedPointIndices,
  formatTooltipDate,
  getPrimaryPlaybackDataKey,
} from "../amChartsHelpers";

const DAY = 24 * 60 * 60 * 1000;
const MAX_GAP_DAY = DAY * 1.1;
const t0 = Date.UTC(2025, 11, 12);

/** Série journalière : une valeur ou null par jour consécutif. */
const daily = (values: Array<number | null>) =>
  values.map((y, i) => ({ x: t0 + i * DAY, y }));

describe("findIsolatedPointIndices", () => {
  it("repère un jour mesuré entre deux jours vides (cas Neb-144, 15/12/2025)", () => {
    // 12/12 seul, 13-14 vides, 15/12 seul, 16 vide, 17-18 reliés
    const points = daily([9.4, null, null, 6.4, null, 5.1, 5.3]);

    expect([...findIsolatedPointIndices(points, false, MAX_GAP_DAY)]).toEqual([0, 3]);
  });

  it("ne marque pas les points reliés à au moins un voisin", () => {
    const points = daily([4, 5, null, 6, 7, 8]);

    expect(findIsolatedPointIndices(points, false, MAX_GAP_DAY).size).toBe(0);
  });

  it("coupe aussi sur un écart de temps sans point vide entre les deux", () => {
    const points = [
      { x: t0, y: 4 },
      { x: t0 + 3 * DAY, y: 5 },
      { x: t0 + 4 * DAY, y: 6 },
    ];

    expect([...findIsolatedPointIndices(points, false, MAX_GAP_DAY)]).toEqual([0]);
  });

  it("avec connect, seul un point unique dans la série est isolé", () => {
    expect([
      ...findIsolatedPointIndices(daily([null, 3, null]), true, null),
    ]).toEqual([1]);
    expect(
      findIsolatedPointIndices(daily([2, null, null, 3]), true, null).size
    ).toBe(0);
  });
});

describe("formatTooltipDate", () => {
  const midnightUtc = Date.UTC(2025, 11, 15);

  it("affiche la date seule en pas de temps journalier", () => {
    const text = formatTooltipDate(midnightUtc, "fr-FR", "jour");

    expect(text).toMatch(/1[45]\/12\/2025/);
    expect(text).not.toContain(":");
  });

  it("garde l'heure pour les autres pas de temps", () => {
    expect(formatTooltipDate(midnightUtc, "fr-FR", "heure")).toMatch(/\d{2}:\d{2}/);
    expect(formatTooltipDate(midnightUtc, "fr-FR")).toMatch(/\d{2}:\d{2}/);
  });

  it("renvoie une chaîne vide pour une date invalide", () => {
    expect(formatTooltipDate("pas une date", "fr-FR", "jour")).toBe("");
  });
});

describe("getPrimaryPlaybackDataKey", () => {
  it("en comparaison, prend la première station tracée qui a des données", () => {
    const data = [
      { timestamp: 1, FR1: null, FR2: 4 },
      { timestamp: 2, FR1: null, FR2: 5 },
    ];

    expect(
      getPrimaryPlaybackDataKey("comparison", ["pm25"], false, data, ["FR1", "FR2"])
    ).toBe("FR2");
    expect(
      getPrimaryPlaybackDataKey("comparison", ["pm25"], false, data, ["FR3"])
    ).toBeNull();
  });

  it("garde la clé du polluant pour un panneau de station", () => {
    expect(
      getPrimaryPlaybackDataKey("atmoRef", ["pm25"], false, [{ timestamp: 1, pm25: 3 }])
    ).toBe("pm25");
  });
});
