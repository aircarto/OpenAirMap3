// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../../i18n";
import ChartPeriodPicker from "../ChartPeriodPicker";

ensureI18n("fr");

const open = () => userEvent.click(screen.getByTestId("chart-period-trigger"));

describe("ChartPeriodPicker", () => {
  it("affiche la période en cours sur le déclencheur", () => {
    render(
      <ChartPeriodPicker
        timeRange={{ type: "preset", preset: "7d" }}
        onTimeRangeChange={vi.fn()}
      />
    );
    const trigger = screen.getByTestId("chart-period-trigger");
    expect(trigger).toHaveAttribute("data-period", "7d");
    expect(trigger).toHaveTextContent(i18n.t("chart.period.presets.7d"));
  });

  it("propose les six périodes, de 3 heures à 12 mois, en choix unique", async () => {
    const onTimeRangeChange = vi.fn();
    render(
      <ChartPeriodPicker
        timeRange={{ type: "preset", preset: "24h" }}
        onTimeRangeChange={onTimeRangeChange}
      />
    );
    await open();

    const group = screen.getByRole("radiogroup", {
      name: i18n.t("chart.period.label"),
    });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("data-period"))).toEqual([
      "3h",
      "24h",
      "7d",
      "30d",
      "90d",
      "365d",
    ]);
    expect(radios[1]).toHaveAttribute("aria-checked", "true");

    await userEvent.click(radios[5]);
    expect(onTimeRangeChange).toHaveBeenCalledWith({
      type: "preset",
      preset: "365d",
    });
    // Le choix ferme le menu.
    expect(screen.queryByTestId("chart-period-menu")).not.toBeInTheDocument();
  });

  it("déplie les dates de la période personnalisée à la demande", async () => {
    const onTimeRangeChange = vi.fn();
    render(
      <ChartPeriodPicker
        timeRange={{ type: "preset", preset: "24h" }}
        onTimeRangeChange={onTimeRangeChange}
      />
    );
    await open();

    const custom = screen.getByTestId("chart-period-custom");
    expect(custom).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("custom-time-range-form")).not.toBeInTheDocument();

    await userEvent.click(custom);
    expect(custom).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("custom-time-range-form")).toBeVisible();
  });

  it("une période personnalisée en cours s'ouvre avec ses dates", async () => {
    render(
      <ChartPeriodPicker
        timeRange={{
          type: "custom",
          custom: {
            startDate: "2026-11-01",
            endDate: "2026-11-15",
            startTime: "00:00",
            endTime: "23:59",
          },
        }}
        onTimeRangeChange={vi.fn()}
      />
    );
    const trigger = screen.getByTestId("chart-period-trigger");
    expect(trigger).toHaveAttribute("data-period", "custom");
    expect(trigger).toHaveTextContent(i18n.t("chart.period.custom"));

    await open();
    expect(screen.getByTestId("custom-range-start-date")).toHaveValue(
      "2026-11-01"
    );
    // Aucune période rapide n'est cochée.
    expect(
      screen
        .getAllByRole("radio")
        .some((radio) => radio.getAttribute("aria-checked") === "true")
    ).toBe(false);
  });

  it("reste fermé quand les réglages sont verrouillés", async () => {
    render(
      <ChartPeriodPicker
        timeRange={{ type: "preset", preset: "24h" }}
        onTimeRangeChange={vi.fn()}
        disabled
      />
    );
    expect(screen.getByTestId("chart-period-trigger")).toBeDisabled();
  });
});
