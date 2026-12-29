// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ensureI18n } from "../../../i18n";
import type { ComparisonState, StationInfo } from "../../../types";
import { COMPARISON_LOAD_ERROR } from "../../map/handlers/comparisonHandlers";

// Graphique et contrôles remplacés par des doubles : on vérifie s'ils sont rendus.
const chartRendered = vi.fn();
const controlsRendered = vi.fn();

vi.mock("../../charts/PanelChartBlock", () => ({
  default: () => {
    chartRendered();
    return null;
  },
}));
vi.mock("../../controls/ChartTimeControls", () => ({
  default: () => {
    controlsRendered();
    return null;
  },
}));
vi.mock("../../../services/DataServiceFactory", () => ({
  DataServiceFactory: { getService: () => ({}) },
}));

import ComparisonSidePanel from "../ComparisonSidePanel";

ensureI18n("fr");

const makeStation = (id: string, name: string): StationInfo => ({
  id,
  name,
  address: "Marseille",
  departmentId: "13",
  source: "atmoRef",
  variables: {
    "39": { label: "PM2.5", code_iso: "39", en_service: true },
  } as unknown as StationInfo["variables"],
});
const longchamp = makeStation("FR03043", "Marseille Longchamp");
const saintLouis = makeStation("FR03014", "Marseille Saint Louis");

const baseState: ComparisonState = {
  isComparisonMode: true,
  comparedStations: [longchamp, saintLouis],
  comparisonData: { pm25: { [longchamp.id]: [] } },
  selectedPollutant: "pm25",
  timeRange: { type: "preset", preset: "24h" },
  timeStep: "heure",
  loading: false,
  error: null,
};

const renderPanel = (state: ComparisonState) =>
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

afterEach(() => {
  cleanup();
  chartRendered.mockClear();
  controlsRendered.mockClear();
});

describe("ComparisonSidePanel : échecs de chargement", () => {
  it("échec partiel : graphique affiché, bandeau et mention sur la station en échec", () => {
    renderPanel({ ...baseState, failedStationIds: [saintLouis.id] });

    expect(chartRendered).toHaveBeenCalled();
    const banner = screen.getByRole("status").textContent;
    expect(banner).toBe(
      "Données indisponibles pour : Marseille Saint Louis. Les autres stations sont affichées."
    );
    // Mention dans la liste des stations sélectionnées (section repliée par défaut)
    fireEvent.click(screen.getByRole("button", { name: /Stations sélectionnées/ }));
    expect(screen.getAllByText("Données indisponibles")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("échec total : message traduit à la place du graphique, contrôles conservés", () => {
    renderPanel({
      ...baseState,
      comparisonData: {},
      error: COMPARISON_LOAD_ERROR,
      failedStationIds: [],
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "Impossible de charger les données de comparaison. Changez de période ou de polluant pour réessayer."
    );
    expect(chartRendered).not.toHaveBeenCalled();
    expect(controlsRendered).toHaveBeenCalled();
  });

  it("sans échec : ni bandeau ni erreur", () => {
    renderPanel(baseState);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(chartRendered).toHaveBeenCalled();
  });
});
