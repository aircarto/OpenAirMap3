// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { ensureI18n } from "../../../i18n";
import type { ComparisonState, StationInfo } from "../../../types";

// Contrôles remplacés par un double : on regarde seulement si le menu Options
// (prop `options`) leur est passé.
const controlsProps = vi.fn();

vi.mock("../../charts/PanelChartBlock", () => ({ default: () => null }));
vi.mock("../../controls/ChartTimeControls", () => ({
  default: (props: { options?: React.ReactNode }) => {
    controlsProps(props);
    return null;
  },
}));
vi.mock("../../../services/DataServiceFactory", () => ({
  DataServiceFactory: {
    getService: () => ({ fetchDeviceLocationHistory: async () => [] }),
  },
}));

import ComparisonSidePanel from "../ComparisonSidePanel";

ensureI18n("fr");

const variables = {
  "39": { label: "PM2.5", code_iso: "39", en_service: true },
} as unknown as StationInfo["variables"];

const neb144: StationInfo = {
  id: "neb-144",
  name: "Neb-144",
  address: "Marignane",
  departmentId: "13",
  source: "atmoMicro",
  variables,
};
const marignane: StationInfo = {
  id: "FR02043",
  name: "Marignane",
  address: "Marignane",
  departmentId: "13",
  source: "atmoRef",
  variables,
};

const point = (extra: Record<string, number>) => ({
  timestamp: "2026-12-22T10:00:00Z",
  value: 5,
  unit: "µg/m³",
  ...extra,
});

const stateWith = (
  microPoints: object[],
  timeStep: string,
  stations: StationInfo[] = [neb144, marignane]
): ComparisonState => ({
  isComparisonMode: true,
  comparedStations: stations,
  comparisonData: {
    pm25: {
      [neb144.id]: microPoints as never,
      [marignane.id]: [point({})] as never,
    },
  },
  selectedPollutant: "pm25",
  timeRange: { type: "preset", preset: "24h" },
  timeStep,
  loading: false,
  error: null,
});

const hasOptions = (state: ComparisonState): boolean => {
  render(
    <ComparisonSidePanel
      isOpen
      comparisonState={state}
      onClose={() => {}}
      onSizeChange={() => {}}
      onRemoveStation={() => {}}
      onComparisonModeToggle={() => {}}
      onLoadComparisonData={vi.fn().mockResolvedValue(undefined)}
      panelSize="normal"
    />
  );
  const props = controlsProps.mock.calls.at(-1)?.[0] as { options?: unknown };
  return Boolean(props?.options);
};

afterEach(() => {
  cleanup();
  controlsProps.mockClear();
});

describe("ComparisonSidePanel : choix « Correction » dans Options", () => {
  it.each(["instantane", "quartHeure", "heure", "jour"])(
    "proposé en %s quand le microcapteur a des valeurs corrigées et brutes",
    (timeStep) => {
      const points = [point({ corrected_value: 4, raw_value: 7 })];
      expect(hasOptions(stateWith(points, timeStep))).toBe(true);
    }
  );

  it("masqué sans valeurs brutes", () => {
    const points = [point({ corrected_value: 4 })];
    expect(hasOptions(stateWith(points, "heure"))).toBe(false);
  });

  it("masqué sans valeurs corrigées", () => {
    const points = [point({ raw_value: 7 })];
    expect(hasOptions(stateWith(points, "heure"))).toBe(false);
  });

  it("masqué sans microcapteur comparé", () => {
    const points = [point({ corrected_value: 4, raw_value: 7 })];
    expect(hasOptions(stateWith(points, "heure", [marignane]))).toBe(false);
  });
});
