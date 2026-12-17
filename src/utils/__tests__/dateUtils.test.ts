import { describe, expect, it } from "vitest";
import { toLocalDateInput } from "../dateUtils";

describe("toLocalDateInput", () => {
  it("donne la date locale, même juste après minuit", () => {
    // 00:30 heure locale : en UTC+1/+2, toISOString() donnerait la veille.
    expect(toLocalDateInput(new Date(2026, 0, 1, 0, 30))).toBe("2026-01-01");
  });

  it("complète mois et jour sur deux chiffres", () => {
    expect(toLocalDateInput(new Date(2026, 8, 5, 12))).toBe("2026-09-05");
  });
});
