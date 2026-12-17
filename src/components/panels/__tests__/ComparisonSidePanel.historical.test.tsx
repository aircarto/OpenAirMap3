import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import "../../../i18n";
import type { ComparisonState, StationInfo } from "../../../types";
import type { TimeRange } from "../../../utils/historicalTimeRange";

type LoadComparisonData = (
  stations: StationInfo[],
  pollutant: string,
  timeRange: TimeRange,
  timeStep: string
) => Promise<void>;

// Le graphique et les contrôles de période sont remplacés par des doubles qui
// exposent les props reçues : c'est ce que le panneau leur transmet qui est testé.
const chartProps = vi.fn();
const controlsProps = vi.fn();

vi.mock("../../charts/PanelChartBlock", () => ({
  default: (props: Record<string, unknown>) => {
    chartProps(props);
    return null;
  },
}));
vi.mock("../../controls/ChartTimeControls", () => ({
  default: (props: Record<string, unknown>) => {
    controlsProps(props);
    return null;
  },
}));
vi.mock("../../../services/DataServiceFactory", () => ({
  DataServiceFactory: { getService: () => ({}) },
}));

import ComparisonSidePanel from "../ComparisonSidePanel";

const station: StationInfo = {
  id: "FR24036",
  name: "Marseille Longchamp",
  address: "Marseille",
  departmentId: "13",
  source: "atmoRef",
  variables: {
    "39": { label: "PM2.5", code_iso: "39", date_debut: "", date_fin: "", en_service: true },
  } as unknown as StationInfo["variables"],
};

const comparisonState: ComparisonState = {
  isComparisonMode: true,
  comparedStations: [station],
  // Données déjà chargées : l'ouverture ne déclenche pas de chargement.
  comparisonData: { pm25: { [station.id]: [] } },
  selectedPollutant: "pm25",
  timeRange: { type: "preset", preset: "24h" },
  timeStep: "heure",
  loading: false,
  error: null,
};

const historicalMode = {
  startDate: "2026-03-01T00:00:00.000Z",
  endDate: "2026-03-15T22:59:59.999Z",
  timeStep: "jour",
  currentDate: "2026-03-08T00:00",
};

const renderPanel = (
  onLoad: ReturnType<typeof vi.fn<LoadComparisonData>>,
  mode: typeof historicalMode | null,
  state: ComparisonState = comparisonState
) => (
  <ComparisonSidePanel
    isOpen
    comparisonState={state}
    onClose={() => {}}
    onSizeChange={() => {}}
    onRemoveStation={() => {}}
    onComparisonModeToggle={() => {}}
    onLoadComparisonData={onLoad}
    panelSize="normal"
    historicalMode={mode}
  />
);

const lastProps = (spy: ReturnType<typeof vi.fn>) =>
  spy.mock.calls[spy.mock.calls.length - 1][0];

afterEach(() => {
  cleanup();
  chartProps.mockClear();
  controlsProps.mockClear();
});

describe("ComparisonSidePanel en mode historique", () => {
  it("ne recharge rien à l'ouverture en temps réel", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    render(renderPanel(onLoad, null));

    expect(onLoad).not.toHaveBeenCalled();
    expect(lastProps(controlsProps).disabled).toBe(false);
  });

  it("charge la période et le pas de temps historiques, verrouille les contrôles", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    const { rerender } = render(renderPanel(onLoad, null));

    rerender(renderPanel(onLoad, historicalMode));

    expect(onLoad).toHaveBeenCalledTimes(1);
    const [stations, pollutant, timeRange, timeStep] = onLoad.mock.calls[0];
    expect(stations).toEqual([station]);
    expect(pollutant).toBe("pm25");
    expect(timeRange.type).toBe("custom");
    expect(timeStep).toBe("jour");

    expect(lastProps(controlsProps).disabled).toBe(true);
    expect(lastProps(chartProps)).toMatchObject({
      playbackMarkerDate: historicalMode.currentDate,
      xAxisMin: historicalMode.startDate,
      xAxisMax: historicalMode.endDate,
    });
  });

  it("revient à 24 h au pas horaire en quittant le mode historique", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    const { rerender } = render(renderPanel(onLoad, null));
    rerender(renderPanel(onLoad, historicalMode));
    rerender(renderPanel(onLoad, null));

    expect(onLoad).toHaveBeenCalledTimes(2);
    const [, , timeRange, timeStep] = onLoad.mock.calls[1];
    expect(timeRange).toEqual({ type: "preset", preset: "24h" });
    expect(timeStep).toBe("heure");
    expect(lastProps(controlsProps).disabled).toBe(false);
  });

  it("recharge quand la période historique change", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    const { rerender } = render(renderPanel(onLoad, historicalMode));
    // Même période, rendu suivant : pas de second chargement
    rerender(renderPanel(onLoad, { ...historicalMode, currentDate: "2026-03-09T00:00" }));
    expect(onLoad).toHaveBeenCalledTimes(1);

    rerender(renderPanel(onLoad, { ...historicalMode, timeStep: "heure" }));
    expect(onLoad).toHaveBeenCalledTimes(2);
    expect(onLoad.mock.calls[1][3]).toBe("heure");
  });

  it("lancée en mode historique, charge une seule fois, sur la période historique", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    // Comparaison qui vient d'être activée : aucune donnée encore chargée
    render(renderPanel(onLoad, historicalMode, { ...comparisonState, comparisonData: {} }));

    expect(onLoad).toHaveBeenCalledTimes(1);
    const [, , timeRange, timeStep] = onLoad.mock.calls[0];
    expect(timeRange).toEqual({
      type: "custom",
      custom: expect.objectContaining({ startDate: "2026-03-01", endDate: "2026-03-15" }),
    });
    expect(timeStep).toBe("jour");
  });

  it("rouverte sur la même fenêtre historique, ne recharge pas", () => {
    const onLoad = vi.fn<LoadComparisonData>().mockResolvedValue(undefined);
    render(renderPanel(onLoad, historicalMode));
    const loadedRange = onLoad.mock.calls[0][2];
    cleanup();
    onLoad.mockClear();

    // Le panneau masqué est démonté : sa réouverture est un nouveau montage.
    render(
      renderPanel(onLoad, historicalMode, {
        ...comparisonState,
        timeRange: loadedRange,
        timeStep: "jour",
      })
    );

    expect(onLoad).not.toHaveBeenCalled();
  });
});
