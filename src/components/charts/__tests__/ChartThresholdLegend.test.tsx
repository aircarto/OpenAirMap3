// @vitest-environment jsdom
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n, { ensureI18n } from "../../../i18n";
import ChartThresholdLegend from "../ChartThresholdLegend";

beforeAll(() => {
  ensureI18n("fr");
});

const renderLegend = (ui: React.ReactElement) =>
  render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);

describe("ChartThresholdLegend", () => {
  it("affiche l'échelle quand les seuils sont communs", () => {
    renderLegend(
      <ChartThresholdLegend selectedPollutants={["pm25"]} source="atmoRef" />
    );

    const legend = screen.getByTestId("chart-threshold-legend");
    expect(legend).toHaveAttribute("aria-label", "Seuils de qualité (µg/m³)");
    expect(screen.getByText("0-6")).toBeInTheDocument();
    expect(screen.getByText("141+")).toBeInTheDocument();
    expect(screen.getByText("Bon")).toBeInTheDocument();
  });

  it("dit pourquoi il n'y a pas de seuils quand les polluants n'ont pas la même échelle", () => {
    renderLegend(
      <ChartThresholdLegend
        selectedPollutants={["pm25", "pm10"]}
        source="atmoRef"
      />
    );
    expect(screen.queryByTestId("chart-threshold-legend")).toBeNull();
    expect(screen.getByTestId("chart-thresholds-mismatch")).toHaveTextContent(
      i18n.t("chart.thresholds.mismatch")
    );
  });

  it("garde l'échelle pour des polluants aux mêmes seuils (PM1 et PM2.5)", () => {
    renderLegend(
      <ChartThresholdLegend
        selectedPollutants={["pm1", "pm25"]}
        source="atmoMicro"
      />
    );
    expect(screen.getByTestId("chart-threshold-legend")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-thresholds-mismatch")).toBeNull();
  });

  it("porte le réglage du fond coloré, et reste affichée fond masqué", () => {
    const changes: boolean[] = [];
    const { rerender } = renderLegend(
      <ChartThresholdLegend
        selectedPollutants={["pm25"]}
        source="atmoRef"
        backgroundShown
        onBackgroundShownChange={(shown) => changes.push(shown)}
      />
    );
    const toggle = screen.getByRole("switch", {
      name: i18n.t("chart.thresholds.background"),
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    toggle.click();
    expect(changes).toEqual([false]);

    rerender(
      <I18nextProvider i18n={i18n}>
        <ChartThresholdLegend
          selectedPollutants={["pm25"]}
          source="atmoRef"
          backgroundShown={false}
          onBackgroundShownChange={() => {}}
        />
      </I18nextProvider>
    );
    expect(screen.getByTestId("chart-threshold-legend")).toBeInTheDocument();
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  });

  it("reste masquée sans données", () => {
    const { container } = renderLegend(
      <ChartThresholdLegend
        selectedPollutants={["pm25"]}
        source="atmoRef"
        hasData={false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
