// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import L from "leaflet";
import { useVisibleDevices } from "../useVisibleDevices";
import type { MeasurementDevice } from "../../../../types";

const fakeMap = {
  getBounds: () => L.latLngBounds([42, 3], [46, 9]),
  on: () => undefined,
  off: () => undefined,
} as unknown as L.Map;

// Liste stable : le hook réagit à chaque nouvelle référence.
const NO_REPORTS: never[] = [];

const buildDevices = (lastValue: number): MeasurementDevice[] =>
  Array.from({ length: 12 }, (_, i) => ({
    id: `d${i}`,
    name: `Capteur ${i}`,
    latitude: 43 + i * 0.1,
    longitude: 5 + i * 0.1,
    source: "atmoMicro",
    pollutant: "pm25",
    value: i === 11 ? lastValue : 10,
    unit: "µg/m³",
    timestamp: "2026-12-10T10:00:00Z",
    status: "active" as const,
  }));

describe("useVisibleDevices", () => {
  it("montre la nouvelle valeur d'un appareil au-delà des 10 premiers après rafraîchissement", () => {
    const mapRef = { current: fakeMap };
    const { result, rerender } = renderHook(
      ({ devices }) => useVisibleDevices({ mapRef, devices, reports: NO_REPORTS }),
      { initialProps: { devices: buildDevices(10) } }
    );

    rerender({ devices: buildDevices(42) });

    const last = result.current.visibleDevices.find((d) => d.id === "d11");
    expect(last?.value).toBe(42);
  });
});
