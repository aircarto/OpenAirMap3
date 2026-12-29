// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n, { ensureI18n } from "../../../../i18n";
import ChartSessionMenu from "../ChartSessionMenu";
import type { MobileAirRoute } from "../../../../types";

ensureI18n("fr");

const route = (
  sensorId: string,
  sessionId: number,
  startTime: string,
  duration: number
): MobileAirRoute => ({
  sensorId,
  sessionId,
  startTime,
  endTime: startTime,
  duration,
  points: [],
  pollutant: "pm25",
  averageValue: 0,
  maxValue: 0,
  minValue: 0,
});

const A1 = route("A", 1, "2026-12-10T09:00:00Z", 30);
const A2 = route("A", 2, "2026-12-12T14:00:00Z", 67);
const B1 = route("B", 7, "2026-12-11T08:00:00Z", 12);

const formatDuration = (minutes: number) => `${minutes} min`;

describe("ChartSessionMenu", () => {
  it("affiche la session du graphique sur le déclencheur", () => {
    render(
      <ChartSessionMenu
        routes={[A1, A2]}
        current={A2}
        onSelect={vi.fn()}
        formatDuration={formatDuration}
      />
    );
    const trigger = screen.getByTestId("chart-session-trigger");
    expect(trigger).toHaveTextContent(i18n.t("chart.session.label"));
    expect(trigger).toHaveTextContent("67 min");
    expect(trigger).toHaveAttribute("data-session-key", "A::2");
  });

  it("un seul capteur : sessions les plus récentes d'abord, sans intertitre", async () => {
    const onSelect = vi.fn();
    render(
      <ChartSessionMenu
        routes={[A1, A2]}
        current={A2}
        onSelect={onSelect}
        formatDuration={formatDuration}
      />
    );
    await userEvent.click(screen.getByTestId("chart-session-trigger"));

    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.getAttribute("data-session-key"))).toEqual([
      "A::2",
      "A::1",
    ]);
    expect(items[0]).toHaveAttribute("aria-checked", "true");
    expect(
      screen.queryByText(i18n.t("chart.session.sensorGroup", { sensorId: "A" }))
    ).not.toBeInTheDocument();

    await userEvent.click(items[1]);
    expect(onSelect).toHaveBeenCalledWith(A1);
  });

  it("plusieurs capteurs : sessions groupées sous le nom du capteur", async () => {
    render(
      <ChartSessionMenu
        routes={[A1, B1, A2]}
        current={B1}
        onSelect={vi.fn()}
        formatDuration={formatDuration}
      />
    );
    await userEvent.click(screen.getByTestId("chart-session-trigger"));

    expect(
      screen.getByText(i18n.t("chart.session.sensorGroup", { sensorId: "A" }))
    ).toBeVisible();
    expect(
      screen.getByText(i18n.t("chart.session.sensorGroup", { sensorId: "B" }))
    ).toBeVisible();
    expect(
      screen
        .getAllByRole("menuitemradio")
        .map((item) => item.getAttribute("data-session-key"))
    ).toEqual(["A::2", "A::1", "B::7"]);
  });
});
