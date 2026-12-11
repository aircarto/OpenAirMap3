import { describe, expect, it } from "vitest";
import {
  calculateDeviceStatistics,
  calculateSourceStatistics,
} from "../deviceStatisticsUtils";
import type { MeasurementDevice } from "../../types";

const device = (overrides: Partial<MeasurementDevice>): MeasurementDevice => ({
  id: "d",
  name: "Capteur",
  latitude: 43.3,
  longitude: 5.4,
  source: "atmoMicro",
  pollutant: "pm25",
  value: 10,
  unit: "µg/m³",
  timestamp: "2026-12-10T10:00:00Z",
  status: "active",
  qualityLevel: "bon",
  ...overrides,
});

describe("deviceStatisticsUtils : valeurs prises en compte", () => {
  const devices = [
    device({ id: "a", value: 10 }),
    device({ id: "b", value: 0, qualityLevel: "bon" }), // vraie mesure à 0
    device({ id: "c", value: 0, status: "inactive", qualityLevel: "default" }), // remplissage
    device({ id: "d", value: Number.NaN }),
  ];

  it("compte une vraie mesure à 0 mais pas un 0 de remplissage", () => {
    const stats = calculateDeviceStatistics(devices);
    expect(stats.minValue).toBe(0);
    expect(stats.averageValue).toBe(5);
  });

  it("applique la même règle par source", () => {
    const [atmoMicro] = calculateSourceStatistics(devices);
    expect(atmoMicro.average).toBe(5);
    expect(atmoMicro.min).toBe(0);
  });
});
