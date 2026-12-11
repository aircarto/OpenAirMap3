import { describe, expect, it } from "vitest";
import {
  getCustomRangeISO,
  isoRangeToCustomTimeRange,
} from "../historicalTimeRange";

describe("isoRangeToCustomTimeRange", () => {
  it.each([
    ["jours", "2026-03-01T00:00:00.000Z", "2026-03-15T22:59:59.999Z"],
    ["heures", "2026-07-10T06:00:00.000Z", "2026-07-10T17:59:59.999Z"],
    ["passage à l'heure d'été", "2026-03-28T00:00:00.000Z", "2026-03-30T21:59:59.999Z"],
  ])("redonne exactement la fenêtre historique (%s)", (_, startDate, endDate) => {
    const range = isoRangeToCustomTimeRange(startDate, endDate);

    expect(range.type).toBe("custom");
    expect(getCustomRangeISO(range.custom!)).toEqual({ startDate, endDate });
  });
});
