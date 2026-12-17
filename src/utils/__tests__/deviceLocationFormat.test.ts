import { describe, expect, it } from "vitest";
import {
  formatLocationInterval,
  formatLocationIntervals,
  resolveDateLocale,
} from "../deviceLocationFormat";

describe("resolveDateLocale", () => {
  it("normalise fr et en", () => {
    expect(resolveDateLocale("fr")).toBe("fr-FR");
    expect(resolveDateLocale("en-US")).toBe("en-GB");
  });

  it("garde les autres langues et retombe sur fr-FR", () => {
    expect(resolveDateLocale("de")).toBe("de");
    expect(resolveDateLocale(undefined)).toBe("fr-FR");
  });
});

describe("formatLocationInterval", () => {
  it("affiche début – fin", () => {
    expect(
      formatLocationInterval(
        "2025-03-03T12:00:00Z",
        "2025-06-12T12:00:00Z",
        "fr-FR",
      ),
    ).toBe("03 mars 2025 – 12 juin 2025");
  });

  it("n'affiche qu'une date quand début et fin tombent le même jour", () => {
    expect(
      formatLocationInterval(
        "2025-03-03T08:00:00Z",
        "2025-03-03T18:00:00Z",
        "fr-FR",
      ),
    ).toBe("03 mars 2025");
  });
});

describe("formatLocationIntervals", () => {
  it("joint plusieurs séjours par « · »", () => {
    expect(
      formatLocationIntervals(
        [
          { start: "2025-03-03T12:00:00Z", end: "2025-03-03T12:00:00Z" },
          { start: "2025-06-12T12:00:00Z", end: "2025-06-12T12:00:00Z" },
        ],
        "fr-FR",
      ),
    ).toBe("03 mars 2025 · 12 juin 2025");
  });

  it("renvoie une chaîne vide sans intervalle", () => {
    expect(formatLocationIntervals([], "fr-FR")).toBe("");
  });
});
