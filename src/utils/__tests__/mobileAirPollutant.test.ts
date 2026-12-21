import { describe, it, expect } from "vitest";
import {
  MOBILEAIR_POLLUTANTS,
  getMobileAirPollutant,
  isMeasuredByMobileAir,
} from "../mobileAirPollutant";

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
});
