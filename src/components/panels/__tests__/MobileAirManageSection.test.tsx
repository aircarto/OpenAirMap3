// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../i18n";
import MobileAirManageSection, {
  type MobileAirManageSectionProps,
} from "../MobileAirManageSection";
import type { MobileAirRoute } from "../../../types";

const route = (sessionId: number, startTime: string): MobileAirRoute =>
  ({
    sensorId: "S1",
    sessionId,
    deviceId: "S1",
    startTime,
    endTime: startTime,
    points: [{ lat: 43.3, lon: 5.4, time: startTime, sensorId: "S1", sessionId }],
    moving: 1,
    duration: 10,
    averageValue: 12,
    maxValue: 20,
    pollutant: "pm25",
  }) as unknown as MobileAirRoute;

// Triées par date décroissante dans la liste : 412 puis 401
const recent = route(412, "2026-11-12T08:14:00Z");
const older = route(401, "2026-11-03T09:30:00Z");

const renderSection = (
  overrides: Partial<MobileAirManageSectionProps> = {}
) => {
  const visibleKeys = new Set(["S1-412"]);
  const props: MobileAirManageSectionProps = {
    sensorIds: ["S1"],
    allRoutes: [recent, older],
    sensorVisibility: {},
    sensorStatus: { S1: "ready" },
    sensorPeriods: {},
    defaultPeriod: { startDate: "2026-11-01", endDate: "2026-11-30" },
    focusRoute: recent,
    isSessionOnMap: (r) => visibleKeys.has(`${r.sensorId}-${r.sessionId}`),
    onSensorVisibilityChange: vi.fn(),
    onSensorRemove: vi.fn(),
    onSensorPeriodChange: vi.fn(),
    onToggleSessionOnMap: vi.fn(),
    onSetSensorSessionsVisible: vi.fn(),
    onFocusRoute: vi.fn(),
    onPreviewRoute: vi.fn(),
    ...overrides,
  };
  render(<MobileAirManageSection {...props} />);
  const rows = screen.getAllByTestId("mobileair-session-row");
  // Chaque ligne : [0] = afficher dans le graphique, [1] = œil carte
  const buttons = (row: HTMLElement) => within(row).getAllByRole("button");
  return { props, rows, buttons };
};

describe("MobileAirManageSection — sessions", () => {
  it("marque la session du graphique et l'état carte de chaque session", () => {
    const { rows, buttons } = renderSection();
    expect(buttons(rows[0])[0]).toHaveAttribute("aria-current", "true");
    expect(buttons(rows[1])[0]).not.toHaveAttribute("aria-current");
    expect(buttons(rows[0])[1]).toHaveAttribute("aria-pressed", "true");
    expect(buttons(rows[1])[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("l'œil ne fait qu'afficher / masquer la session sur la carte", () => {
    const { props, rows, buttons } = renderSection();
    fireEvent.click(buttons(rows[1])[1]);
    expect(props.onToggleSessionOnMap).toHaveBeenCalledWith(older, true);
    fireEvent.click(buttons(rows[0])[1]);
    expect(props.onToggleSessionOnMap).toHaveBeenCalledWith(recent, false);
    expect(props.onFocusRoute).not.toHaveBeenCalled();
  });

  it("un clic sur la ligne affiche la session dans le graphique", () => {
    const { props, rows, buttons } = renderSection();
    fireEvent.click(buttons(rows[1])[0]);
    expect(props.onFocusRoute).toHaveBeenCalledWith(older);
    expect(props.onToggleSessionOnMap).not.toHaveBeenCalled();
    expect(props.onSensorVisibilityChange).not.toHaveBeenCalled();
  });

  it("rend le capteur visible avant d'afficher une de ses sessions", () => {
    const { props, rows, buttons } = renderSection({
      sensorVisibility: { S1: false },
    });
    fireEvent.click(buttons(rows[1])[0]);
    expect(props.onSensorVisibilityChange).toHaveBeenCalledWith("S1", true);
    expect(props.onFocusRoute).toHaveBeenCalledWith(older);

    fireEvent.click(buttons(rows[1])[1]);
    expect(props.onSensorVisibilityChange).toHaveBeenCalledTimes(2);
  });

  it("signale le survol d'une ligne pour la mise en évidence carte", () => {
    const { props, rows } = renderSection();
    fireEvent.mouseEnter(rows[1]);
    expect(props.onPreviewRoute).toHaveBeenLastCalledWith(older);
    fireEvent.mouseLeave(rows[1]);
    expect(props.onPreviewRoute).toHaveBeenLastCalledWith(null);
  });
});
