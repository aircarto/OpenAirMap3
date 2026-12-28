import { describe, expect, it } from "vitest";
import { isWindowZoomed, scaleZoomWindow } from "../chartZoom";

describe("chartZoom", () => {
  it("considère l'axe entier, marges de l'axe fixe comprises, comme non zoomé", () => {
    expect(isWindowZoomed({ start: 0, end: 1 })).toBe(false);
    // Période fixe : 1 % de marge de chaque côté.
    expect(isWindowZoomed({ start: 0.0098, end: 0.9902 })).toBe(false);
    expect(isWindowZoomed({ start: 0.2, end: 0.8 })).toBe(true);
  });

  it("zoome autour du centre de la vue", () => {
    expect(scaleZoomWindow({ start: 0, end: 1 }, 0.5)).toEqual({
      start: 0.25,
      end: 0.75,
    });
    const out = scaleZoomWindow({ start: 0.4, end: 0.6 }, 2);
    expect(out.start).toBeCloseTo(0.3);
    expect(out.end).toBeCloseTo(0.7);
  });

  it("glisse en butée au lieu de déborder de l'axe", () => {
    const out = scaleZoomWindow({ start: 0, end: 0.4 }, 2);
    expect(out.start).toBe(0);
    expect(out.end).toBeCloseTo(0.8);
    const end = scaleZoomWindow({ start: 0.7, end: 1 }, 2);
    expect(end.start).toBeCloseTo(0.4);
    expect(end.end).toBe(1);
  });

  it("ne dépasse ni l'axe entier ni 1 % de l'axe", () => {
    expect(scaleZoomWindow({ start: 0.1, end: 0.9 }, 2)).toEqual({
      start: 0,
      end: 1,
    });
    const tiny = scaleZoomWindow({ start: 0.5, end: 0.51 }, 0.5);
    expect(tiny.end - tiny.start).toBeCloseTo(0.01);
  });
});
