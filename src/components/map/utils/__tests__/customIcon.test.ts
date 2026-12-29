// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { MeasurementDevice } from "../../../../types";
import { createCustomIcon } from "../mapIconUtils";

const device = (overrides: Partial<MeasurementDevice> = {}) =>
  ({
    id: "a",
    name: "Capteur",
    latitude: 43.3,
    longitude: 5.4,
    source: "atmoMicro",
    pollutant: "pm25",
    value: 12.2,
    unit: "µg/m³",
    timestamp: "2026-12-29T10:00:00Z",
    status: "active",
    qualityLevel: "moyen",
    ...overrides,
  }) as MeasurementDevice;

describe("createCustomIcon", () => {
  it("partage l'icône entre appareils de même aspect", () => {
    expect(createCustomIcon(device())).toBe(
      createCustomIcon(device({ id: "b", value: 11.8 }))
    );
  });

  it.each<[string, Partial<MeasurementDevice>]>([
    ["source", { source: "atmoRef" }],
    ["valeur affichée", { value: 13 }],
    ["niveau de qualité", { qualityLevel: "bon" }],
    ["statut", { status: "inactive" }],
    ["correction", { has_correction: true }],
  ])("distingue : %s", (_label, change) => {
    const icon = createCustomIcon(device(change));
    expect(icon).not.toBe(createCustomIcon(device()));
    expect(icon.options.html).not.toBe(createCustomIcon(device()).options.html);
  });

  it("distingue la sélection et le chargement", () => {
    const base = createCustomIcon(device()).options.html;
    const selected = createCustomIcon(device(), { isSelected: true });
    const loading = createCustomIcon(device(), { loading: true });
    expect(selected.options.html).toContain("animation");
    expect(loading.options.html).toContain("opacity");
    expect(base).not.toContain("animation");
    expect(base).not.toContain("opacity");
  });
});
