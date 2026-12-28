import { describe, it, expect } from "vitest";
import type { MobileAirDataPoint } from "../../types";
import {
  MOBILEAIR_POLLUTANTS,
  getMobileAirField,
  getMobileAirPollutant,
  getMobileAirValue,
  isMeasuredByMobileAir,
} from "../mobileAirPollutant";

const point = (values: Partial<MobileAirDataPoint>): MobileAirDataPoint =>
  ({ PM1: 3, PM25: 7, PM10: 12, ...values }) as MobileAirDataPoint;

describe("mobileAirPollutant", () => {
  it("liste les seules particules", () => {
    expect([...MOBILEAIR_POLLUTANTS].sort()).toEqual(["pm1", "pm10", "pm25"]);
  });

  it.each(["pm1", "pm25", "pm10"])("garde %s, mesuré par MobileAir", (code) => {
    expect(isMeasuredByMobileAir(code)).toBe(true);
    expect(getMobileAirPollutant(code)).toBe(code);
  });

  it.each(["no2", "o3", "so2", "bruitDB"])(
    "remplace %s, non mesuré, par PM2.5",
    (code) => {
      expect(isMeasuredByMobileAir(code)).toBe(false);
      expect(getMobileAirPollutant(code)).toBe("pm25");
    }
  );

  it("donne le champ de l'API de chaque polluant mesuré", () => {
    expect(getMobileAirField("pm1")).toBe("PM1");
    expect(getMobileAirField("pm25")).toBe("PM25");
    expect(getMobileAirField("pm10")).toBe("PM10");
  });

  it("lit la valeur du champ de chaque polluant", () => {
    const p = point({});
    expect(getMobileAirValue(p, "pm1")).toBe(3);
    expect(getMobileAirValue(p, "pm25")).toBe(7);
    expect(getMobileAirValue(p, "pm10")).toBe(12);
  });

  it("ne retombe pas sur PM25 pour un polluant non mesuré", () => {
    expect(getMobileAirField("no2")).toBeNull();
    expect(getMobileAirValue(point({}), "no2")).toBeNull();
  });

  it("renvoie null pour une valeur absente ou NaN", () => {
    expect(
      getMobileAirValue(point({ PM25: undefined as unknown as number }), "pm25")
    ).toBeNull();
    expect(getMobileAirValue(point({ PM25: NaN }), "pm25")).toBeNull();
  });
});
