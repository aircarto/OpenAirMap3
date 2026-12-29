// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../../i18n";
import ChartHistoricalBanner from "../ChartHistoricalBanner";

ensureI18n("fr");

describe("ChartHistoricalBanner", () => {
  it("explique le blocage et propose de revenir au direct", async () => {
    const onGoLive = vi.fn();
    render(<ChartHistoricalBanner onGoLive={onGoLive} />);
    expect(screen.getByTestId("chart-historical-banner")).toHaveTextContent(
      i18n.t("chart.historicalBanner.message")
    );
    await userEvent.click(
      screen.getByRole("button", { name: i18n.t("chart.historicalBanner.goLive") })
    );
    expect(onGoLive).toHaveBeenCalledTimes(1);
  });

  it("sans action disponible, garde l'explication seule", () => {
    render(<ChartHistoricalBanner />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
