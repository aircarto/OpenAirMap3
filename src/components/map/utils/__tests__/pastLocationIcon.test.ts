// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  createPastLocationIcon,
  PAST_LOCATION_ICON_SIZE,
} from "../mapIconUtils";

describe("createPastLocationIcon", () => {
  const icon = createPastLocationIcon();

  it("est ancrée au centre : le point central est la position exacte", () => {
    expect(icon.options.iconSize).toEqual([
      PAST_LOCATION_ICON_SIZE,
      PAST_LOCATION_ICON_SIZE,
    ]);
    expect(icon.options.iconAnchor).toEqual([
      PAST_LOCATION_ICON_SIZE / 2,
      PAST_LOCATION_ICON_SIZE / 2,
    ]);
  });

  it("n'utilise aucune image de marqueur de mesure", () => {
    const html = String(icon.options.html);
    expect(icon.options.className).toBe("past-location-marker-div");
    expect(html).toContain("past-location-marker__dot");
    expect(html).not.toContain("<img");
  });
});
