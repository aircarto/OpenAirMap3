// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n, { ensureI18n } from "../../../i18n";

ensureI18n("fr");
import HistoricalTimeRangeSelector from "../HistoricalTimeRangeSelector";
import type { TimeRange } from "../../../utils/historicalTimeRange";

const PRESET: TimeRange = { type: "preset", preset: "24h" };

/**
 * Deux garanties du passage en flyout, invérifiables à l'œil :
 *
 * 1. En `inline`, aucun écouteur `document` n'est armé. L'écouteur `mousedown`
 *    du mode superposé ferait doublon avec le `DismissableLayer` d'un popover
 *    Radix hôte, qui écoute lui aussi sur `document` — et en phase de capture,
 *    donc un `stopPropagation` React n'y changerait rien.
 * 2. Le sélecteur ne connaît pas le pas de temps : aucune période n'est
 *    refusée ni raccourcie ici. C'est `useChartTimeControls` qui adapte le pas
 *    (le dernier choix gagne).
 */
describe("HistoricalTimeRangeSelector", () => {
  let addSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    addSpy = vi.spyOn(document, "addEventListener");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const mousedownRegistrations = () =>
    addSpy.mock.calls.filter(([type]) => type === "mousedown");

  it("arme l'écouteur de clic extérieur en présentation superposée (défaut)", () => {
    render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={vi.fn()}
      />
    );

    expect(mousedownRegistrations()).toHaveLength(1);
  });

  it("n'arme aucun écouteur document en présentation inline", () => {
    render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={vi.fn()}
        customRangePresentation="inline"
      />
    );

    expect(mousedownRegistrations()).toHaveLength(0);
  });

  it("le bloc personnalisé sort du flux positionné en inline, et y reste en superposé", async () => {
    const { unmount } = render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={vi.fn()}
        customRangePresentation="inline"
      />
    );

    const trigger = screen.getByRole("button", { expanded: false });
    fireEvent.click(trigger);

    const panelId = trigger.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const inlinePanel = document.getElementById(panelId!);
    expect(inlinePanel).not.toBeNull();
    expect(inlinePanel!.className).not.toContain("absolute");
    unmount();

    render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={vi.fn()}
      />
    );
    const popoverTrigger = screen.getByRole("button", { expanded: false });
    fireEvent.click(popoverTrigger);
    const popoverPanel = document.getElementById(
      popoverTrigger.getAttribute("aria-controls")!
    );
    expect(popoverPanel!.className).toContain("absolute");
  });

  it("propose tous les préréglages, quelle que soit la limite d'un pas de temps", () => {
    const onTimeRangeChange = vi.fn();
    render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={onTimeRangeChange}
      />
    );
    const presets = screen.getAllByRole("radio");
    expect(presets).toHaveLength(4);
    presets.forEach((preset) => expect(preset).toBeEnabled());

    fireEvent.click(presets[3]);
    expect(onTimeRangeChange).toHaveBeenCalledWith({
      type: "preset",
      preset: "30d",
    });
  });

  it("applique « 365 derniers jours » sans le raccourcir", () => {
    const onTimeRangeChange = vi.fn();
    render(
      <HistoricalTimeRangeSelector
        timeRange={PRESET}
        onTimeRangeChange={onTimeRangeChange}
      />
    );
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    fireEvent.click(screen.getByText(i18n.t("historical.last365Days")));

    const [{ custom }] = onTimeRangeChange.mock.lastCall!;
    const days =
      (new Date(custom.endDate).getTime() - new Date(custom.startDate).getTime()) /
      86_400_000;
    expect(Math.round(days)).toBe(365);
  });
});
