import { describe, expect, it } from "vitest";
import type { MeasurementDevice } from "../../types";
import { formatTooltipDate } from "../dateUtils";
import {
  getNoValueReasonKey,
  isLongSilent,
  latestTimestamp,
  withoutLongSilent,
} from "../deviceEmission";
import { withMissingDevicesAsInactive } from "../instantSnapshot";

const now = Date.parse("2026-12-28T12:00:00Z");
const gray = (lastEmission?: string) =>
  ({ status: "inactive", lastEmission }) as const;

describe("getNoValueReasonKey", () => {
  it("distingue un capteur qui émet d'un capteur hors ligne", () => {
    expect(getNoValueReasonKey(gray("2026-12-28T11:00:00+00:00"), now)).toBe(
      "tooltip.noValueEmitting"
    );
    expect(getNoValueReasonKey(gray("2026-12-28T10:59:59+00:00"), now)).toBe(
      "tooltip.noValueOffline"
    );
  });

  it("n'explique rien sans date d'émission, ni pour un capteur qui a une valeur", () => {
    expect(getNoValueReasonKey(gray(), now)).toBeNull();
    expect(getNoValueReasonKey(undefined, now)).toBeNull();
    expect(
      getNoValueReasonKey(
        { status: "active", lastEmission: "2026-01-01T00:00:00Z" },
        now
      )
    ).toBeNull();
  });

  it("n'explique pas un créneau passé par l'état actuel du capteur", () => {
    const live = {
      id: "a",
      source: "atmoMicro",
      status: "inactive",
      lastEmission: "2025-12-12T18:37:23+00:00",
    } as MeasurementDevice;
    const [past] = withMissingDevicesAsInactive([], [live]);
    expect(getNoValueReasonKey(past, now)).toBeNull();
  });
});

describe("capteurs muets depuis longtemps", () => {
  const device = (id: string, lastEmission?: string, status = "inactive") =>
    ({ id, source: "atmoMicro", status, lastEmission }) as MeasurementDevice;

  it("au-delà de 30 jours sans émission, pas avant", () => {
    expect(isLongSilent(gray("2026-11-28T12:00:00Z"), now)).toBe(false);
    expect(isLongSilent(gray("2026-11-28T11:59:59Z"), now)).toBe(true);
  });

  it("jamais sans date connue, ni pour un capteur qui a une valeur", () => {
    expect(isLongSilent(gray(), now)).toBe(false);
    expect(isLongSilent(gray(""), now)).toBe(false);
    expect(
      isLongSilent({ status: "active", lastEmission: "2026-01-01T00:00:00Z" }, now)
    ).toBe(false);
  });

  it("les retire, sauf le capteur ouvert et les capteurs comparés", () => {
    const old = "2026-04-02T00:45:41Z";
    const devices = [
      device("muet", old),
      device("ouvert", old),
      device("recent", "2026-12-20T00:00:00Z"),
      device("sans-date"),
    ];
    expect(
      withoutLongSilent(devices, ["ouvert"], now).map(({ id }) => id)
    ).toEqual(["ouvert", "recent", "sans-date"]);
  });
});

describe("latestTimestamp", () => {
  it("garde le plus récent et ignore les absents ou invalides", () => {
    const [older, newer] = ["2026-12-28T10:00:00Z", "2026-12-28T11:00:00Z"];
    expect(latestTimestamp(older, newer)).toBe(newer);
    expect(latestTimestamp(newer, older)).toBe(newer);
    expect(latestTimestamp(null, older)).toBe(older);
    expect(latestTimestamp(older, "invalide")).toBe(older);
    expect(latestTimestamp(undefined, null)).toBeUndefined();
  });
});

describe("formatTooltipDate", () => {
  it("dit « Date inconnue » pour un horodatage vide", () => {
    expect(formatTooltipDate("")).toBe("Date inconnue");
  });
});
