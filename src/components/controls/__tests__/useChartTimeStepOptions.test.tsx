import React from "react";
import { describe, expect, it } from "vitest";
import { render, renderHook, screen } from "@testing-library/react";
import i18n, { ensureI18n } from "../../../i18n";
import {
  useChartTimeStepOptions,
  type UseChartTimeStepOptionsParams,
} from "../useChartTimeStepOptions";
import type { TimeRange } from "../../../utils/historicalTimeRange";

ensureI18n("fr");

const WEEK: TimeRange = { type: "preset", preset: "7d" };
// 90 jours : au-delà du Scan (60 j), en deçà du quart d'heure (180 j).
const NINETY_DAYS: TimeRange = {
  type: "custom",
  custom: { startDate: "2026-01-01", endDate: "2026-04-01" },
};

const run = (params: Partial<UseChartTimeStepOptionsParams>) =>
  renderHook(() =>
    useChartTimeStepOptions({
      timeRange: WEEK,
      isTimeStepAvailable: () => true,
      ...params,
    })
  ).result.current;

describe("useChartTimeStepOptions", () => {
  it("propose les quatre pas, dans l'ordre, tous actifs sur une semaine", () => {
    const { timeStepOptions, timeStepHint } = run({});
    expect(timeStepOptions.map((o) => o.key)).toEqual([
      "instantane",
      "quartHeure",
      "heure",
      "jour",
    ]);
    expect(timeStepOptions.every((o) => !o.disabled)).toBe(true);
    expect(timeStepHint).toBeNull();
  });

  it("grise un pas que la source ne fournit pas, avec son infobulle", () => {
    const { timeStepOptions } = run({
      isTimeStepAvailable: (step) => step !== "instantane",
      unavailableTitle: () => "pas de scan ici",
    });
    const scan = timeStepOptions.find((o) => o.key === "instantane")!;
    expect(scan.disabled).toBe(true);
    expect(scan.title).toBe("pas de scan ici");
  });

  it("grise le Scan au-delà de 60 jours et l'explique sous les pas", () => {
    const { timeStepOptions, timeStepHint } = run({ timeRange: NINETY_DAYS });
    const disabled = timeStepOptions.filter((o) => o.disabled).map((o) => o.key);
    expect(disabled).toEqual(["instantane"]);
    expect(timeStepOptions[0].title).toBe(
      i18n.t("panels.stationSidePanel.timeStepRangeLimit", { maxDays: 60 })
    );

    render(<>{timeStepHint}</>);
    const scanLabel = i18n.t("panels.stationSidePanel.timeStepScan");
    expect(screen.getByText(new RegExp(scanLabel))).toBeInTheDocument();
  });

  it("n'explique pas par la période un pas que la source ne fournit pas", () => {
    const { timeStepOptions, timeStepHint } = run({
      timeRange: NINETY_DAYS,
      isTimeStepAvailable: (step) => step !== "instantane",
      unavailableTitle: () => "pas de scan ici",
    });
    expect(timeStepOptions[0].title).toBe("pas de scan ici");
    expect(timeStepHint).toBeNull();
  });

  it("applique le libellé propre à la source", () => {
    const { timeStepOptions } = run({
      labelOverride: (step) =>
        step === "instantane" ? { label: "scan 2min", shortLabel: "2 min" } : undefined,
    });
    expect(timeStepOptions[0]).toMatchObject({
      label: "scan 2min",
      shortLabel: "2 min",
      title: "scan 2min",
    });
    // Sans libellé court propre, le libellé court reprend le libellé complet.
    expect(timeStepOptions[2].shortLabel).toBe(timeStepOptions[2].label);
  });
});
