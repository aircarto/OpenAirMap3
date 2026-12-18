import { describe, expect, it } from "vitest";
import {
  adjustTimeRangeForTimeStep,
  getTimeRangeDays,
  isTimeStepValidForRange,
  PRESET_DAYS,
  type TimeRange,
} from "../historicalTimeRange";

const custom = (startDate: string, endDate: string): TimeRange => ({
  type: "custom",
  custom: { startDate, endDate, startTime: "08:00", endTime: "18:00" },
});

describe("getTimeRangeDays", () => {
  it.each([
    ["3h", 0.125],
    ["24h", 1],
    ["7d", 7],
    ["30d", 30],
  ] as const)("préréglage %s = %s jour(s)", (preset, days) => {
    expect(getTimeRangeDays({ type: "preset", preset })).toBe(days);
    expect(PRESET_DAYS[preset]).toBe(days);
  });

  it("compte les jours d'une plage personnalisée", () => {
    expect(getTimeRangeDays(custom("2026-01-01", "2026-03-02"))).toBe(60);
  });

  it("ignore le passage à l'heure d'été", () => {
    expect(getTimeRangeDays(custom("2026-03-28", "2026-03-30"))).toBe(2);
  });

  it("renvoie null pour une période incomplète", () => {
    expect(getTimeRangeDays({ type: "preset" })).toBeNull();
    expect(getTimeRangeDays({ type: "custom" })).toBeNull();
  });
});

describe("isTimeStepValidForRange", () => {
  it("accepte toujours les pas sans limite d'historique", () => {
    const long = custom("2025-01-01", "2026-12-01");
    expect(isTimeStepValidForRange("heure", long)).toBe(true);
    expect(isTimeStepValidForRange("jour", long)).toBe(true);
  });

  it("limite le Scan à 60 jours et le quart d'heure à 180 jours", () => {
    expect(isTimeStepValidForRange("instantane", custom("2026-01-01", "2026-03-02"))).toBe(true);
    expect(isTimeStepValidForRange("instantane", custom("2026-01-01", "2026-03-03"))).toBe(false);
    expect(isTimeStepValidForRange("quartHeure", custom("2026-01-01", "2026-06-30"))).toBe(true);
    expect(isTimeStepValidForRange("quartHeure", custom("2026-01-01", "2026-07-01"))).toBe(false);
  });

  it("accepte tous les préréglages, qui durent au plus 30 jours", () => {
    for (const preset of ["3h", "24h", "7d", "30d"] as const) {
      for (const step of ["instantane", "quartHeure", "heure", "jour"]) {
        expect(isTimeStepValidForRange(step, { type: "preset", preset })).toBe(true);
      }
    }
  });

  it("accepte une période incomplète", () => {
    expect(isTimeStepValidForRange("instantane", { type: "custom" })).toBe(true);
  });
});

describe("adjustTimeRangeForTimeStep", () => {
  it("laisse intacte une période dans la limite", () => {
    const range = custom("2026-01-01", "2026-02-01");
    expect(adjustTimeRangeForTimeStep(range, "instantane")).toEqual({
      adjustedRange: range,
      wasAdjusted: false,
    });
  });

  it("laisse intacte toute période pour un pas sans limite", () => {
    const range = custom("2024-01-01", "2026-01-01");
    expect(adjustTimeRangeForTimeStep(range, "heure").wasAdjusted).toBe(false);
  });

  it("avance la date de début d'une plage trop longue et garde la date de fin", () => {
    const { adjustedRange, wasAdjusted } = adjustTimeRangeForTimeStep(
      custom("2026-01-01", "2026-12-01"),
      "instantane"
    );
    expect(wasAdjusted).toBe(true);
    // Heures retirées : la plage repart de 00:00 à 23:59.
    expect(adjustedRange).toEqual({
      type: "custom",
      custom: { startDate: "2026-10-02", endDate: "2026-12-01" },
    });
    expect(isTimeStepValidForRange("instantane", adjustedRange)).toBe(true);
  });

  it("ne change aucun préréglage, tous dans les limites", () => {
    const range: TimeRange = { type: "preset", preset: "30d" };
    expect(adjustTimeRangeForTimeStep(range, "instantane")).toEqual({
      adjustedRange: range,
      wasAdjusted: false,
    });
  });
});
