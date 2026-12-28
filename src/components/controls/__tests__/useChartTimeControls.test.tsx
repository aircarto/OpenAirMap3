import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import i18n, { ensureI18n } from "../../../i18n";
import {
  useChartTimeControls,
  type ChartTimeSelection,
  type UseChartTimeControlsParams,
} from "../useChartTimeControls";
import type { TimeRange } from "../../../utils/historicalTimeRange";

ensureI18n("fr");

// Le JSX n'est utilisé qu'à travers renderHook : garder React dans la portée
// pour le runtime JSX classique.
void React;

const WEEK: TimeRange = { type: "preset", preset: "7d" };
// 90 jours : au-delà des mesures brutes (60 j), en deçà du quart d'heure (180 j).
const NINETY_DAYS: TimeRange = {
  type: "custom",
  custom: { startDate: "2026-01-01", endDate: "2026-04-01" },
};

/**
 * Monte le hook comme un panneau : `onApply` met à jour la sélection, que le
 * hook reçoit au rendu suivant.
 */
const setup = (
  initial: ChartTimeSelection,
  params: Partial<UseChartTimeControlsParams> = {}
) => {
  const onApply = vi.fn();
  const hook = renderHook(
    ({ selection }: { selection: ChartTimeSelection }) =>
      useChartTimeControls({
        ...selection,
        onApply: (next, options) => {
          if (options) onApply(next, options);
          else onApply(next);
          hook.rerender({ selection: next });
        },
        ...params,
      }),
    { initialProps: { selection: initial } }
  );
  return { hook, onApply };
};

describe("useChartTimeControls", () => {
  it("propose les quatre choix de valeurs, dans l'ordre, tous actifs", () => {
    const { hook } = setup({ timeRange: WEEK, timeStep: "heure" });
    const options = hook.result.current.timeStepOptions;
    expect(options.map((o) => o.key)).toEqual([
      "instantane",
      "quartHeure",
      "heure",
      "jour",
    ]);
    expect(options.every((o) => !o.disabled)).toBe(true);
    expect(options[0]).toMatchObject({
      label: i18n.t("chart.values.instantane"),
      shortLabel: i18n.t("chart.values.instantaneShort"),
    });
  });

  it("ne grise jamais un choix à cause de la période", () => {
    const { hook } = setup({ timeRange: NINETY_DAYS, timeStep: "heure" });
    expect(
      hook.result.current.timeStepOptions.every((o) => !o.disabled)
    ).toBe(true);
  });

  it("masque un choix que la source ne propose jamais", () => {
    const { hook } = setup(
      { timeRange: WEEK, timeStep: "heure" },
      { isTimeStepOffered: (step) => step !== "instantane" }
    );
    expect(hook.result.current.timeStepOptions.map((o) => o.key)).toEqual([
      "quartHeure",
      "heure",
      "jour",
    ]);
  });

  it("grise un choix momentanément indisponible, avec son infobulle", () => {
    const { hook } = setup(
      { timeRange: WEEK, timeStep: "heure" },
      {
        isTimeStepAvailable: (step) => step !== "jour",
        unavailableTitle: () => "pas pour ces polluants",
      }
    );
    const day = hook.result.current.timeStepOptions.find(
      (o) => o.key === "jour"
    )!;
    expect(day).toMatchObject({ disabled: true, title: "pas pour ces polluants" });
  });

  it("applique le libellé propre à la source", () => {
    const { hook } = setup(
      { timeRange: WEEK, timeStep: "heure" },
      {
        labelOverride: (step) =>
          step === "instantane"
            ? { label: "Toutes les 2 min", shortLabel: "2 min" }
            : undefined,
      }
    );
    expect(hook.result.current.timeStepOptions[0]).toMatchObject({
      label: "Toutes les 2 min",
      shortLabel: "2 min",
      title: "Toutes les 2 min",
    });
  });

  it("période compatible : appliquée telle quelle, sans message", () => {
    const { hook, onApply } = setup({ timeRange: WEEK, timeStep: "instantane" });
    const month: TimeRange = { type: "preset", preset: "30d" };
    act(() => hook.result.current.onTimeRangeChange(month));
    expect(onApply).toHaveBeenCalledWith({ timeRange: month, timeStep: "instantane" });
    expect(hook.result.current.notice).toBeNull();
  });

  it("période trop longue : la période gagne, les valeurs passent au choix le plus proche", () => {
    const { hook, onApply } = setup({ timeRange: WEEK, timeStep: "instantane" });
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    expect(onApply).toHaveBeenLastCalledWith({
      timeRange: NINETY_DAYS,
      timeStep: "quartHeure",
    });
    expect(hook.result.current.notice?.message).toBe(
      i18n.t("chart.timeControls.timeStepAdapted", {
        from: i18n.t("chart.values.instantane"),
        to: i18n.t("chart.values.quartHeure"),
        max: 60,
      })
    );
  });

  it("saute un choix indisponible en cherchant le plus proche", () => {
    const { hook, onApply } = setup(
      { timeRange: WEEK, timeStep: "instantane" },
      { isTimeStepAvailable: (step) => step !== "quartHeure" }
    );
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    expect(onApply).toHaveBeenLastCalledWith({
      timeRange: NINETY_DAYS,
      timeStep: "heure",
    });
  });

  it("sans autre choix possible (bruit NebuleAir), la période est raccourcie", () => {
    const { hook, onApply } = setup(
      { timeRange: WEEK, timeStep: "instantane" },
      { isTimeStepAvailable: (step) => step === "instantane" }
    );
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    const [{ timeRange, timeStep }] = onApply.mock.lastCall!;
    expect(timeStep).toBe("instantane");
    expect(timeRange).toMatchObject({
      type: "custom",
      custom: { endDate: "2026-04-01" },
    });
    expect(hook.result.current.notice?.message).toBe(
      i18n.t("chart.timeControls.timeRangeShortened", {
        step: i18n.t("chart.values.instantane"),
        max: 60,
      })
    );
  });

  it("valeurs trop fines pour la période : les valeurs gagnent, la période est raccourcie", () => {
    const { hook, onApply } = setup({ timeRange: NINETY_DAYS, timeStep: "heure" });
    act(() => hook.result.current.onTimeStepChange("instantane"));
    const [{ timeRange, timeStep }] = onApply.mock.lastCall!;
    expect(timeStep).toBe("instantane");
    expect(timeRange.custom).toMatchObject({
      startDate: "2026-01-31",
      endDate: "2026-04-01",
    });
    expect(hook.result.current.notice).not.toBeNull();
  });

  it("Annuler rétablit la période et les valeurs d'avant, et retire le message", () => {
    const { hook, onApply } = setup({ timeRange: WEEK, timeStep: "instantane" });
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    act(() => hook.result.current.notice!.onUndo());
    expect(onApply).toHaveBeenLastCalledWith({
      timeRange: WEEK,
      timeStep: "instantane",
    });
    expect(hook.result.current.notice).toBeNull();
  });

  it("le message reste jusqu'au choix suivant, qui l'efface s'il n'adapte rien", () => {
    vi.useFakeTimers();
    try {
      const { hook } = setup({ timeRange: WEEK, timeStep: "instantane" });
      act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
      act(() => {
        vi.advanceTimersByTime(60_000);
      });
      expect(hook.result.current.notice).not.toBeNull();

      act(() => hook.result.current.onTimeStepChange("jour"));
      expect(hook.result.current.notice).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("un changement venu d'ailleurs efface le message", () => {
    const { hook } = setup({ timeRange: WEEK, timeStep: "instantane" });
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    expect(hook.result.current.notice).not.toBeNull();

    hook.rerender({ selection: { timeRange: WEEK, timeStep: "heure" } });
    expect(hook.result.current.notice).toBeNull();
  });

  it("verrouillé (mode historique) : aucun choix n'est appliqué", () => {
    const { hook, onApply } = setup(
      { timeRange: WEEK, timeStep: "heure" },
      { locked: true }
    );
    act(() => hook.result.current.onTimeRangeChange(NINETY_DAYS));
    act(() => hook.result.current.onTimeStepChange("jour"));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("ignore un choix indisponible", () => {
    const { hook, onApply } = setup(
      { timeRange: WEEK, timeStep: "heure" },
      { isTimeStepAvailable: (step) => step !== "jour" }
    );
    act(() => hook.result.current.onTimeStepChange("jour"));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("une option qui exige l'horaire y fait passer, avec son message et Annuler", () => {
    const { hook, onApply } = setup({ timeRange: WEEK, timeStep: "quartHeure" });
    act(() =>
      hook.result.current.switchTimeStep("heure", "modélisation : horaire", {
        loadModeling: true,
      })
    );
    expect(onApply).toHaveBeenLastCalledWith(
      { timeRange: WEEK, timeStep: "heure" },
      { loadModeling: true }
    );
    expect(hook.result.current.notice?.message).toBe("modélisation : horaire");

    act(() => hook.result.current.notice!.onUndo());
    expect(onApply).toHaveBeenLastCalledWith({
      timeRange: WEEK,
      timeStep: "quartHeure",
    });
  });

  describe("graphique vide : élargir aux 30 derniers jours", () => {
    it.each(["3h", "24h", "7d"] as const)(
      "proposé depuis la période rapide %s, et passe aux 30 derniers jours",
      (preset) => {
        const { hook, onApply } = setup({
          timeRange: { type: "preset", preset },
          timeStep: "heure",
        });
        const action = hook.result.current.emptyAction;
        expect(action?.label).toBe("Élargir aux 30 derniers jours");

        act(() => action!.onClick());
        expect(onApply).toHaveBeenLastCalledWith({
          timeRange: { type: "preset", preset: "30d" },
          timeStep: "heure",
        });
        // Déjà sur 30 jours : plus rien à proposer.
        expect(hook.result.current.emptyAction).toBeNull();
      }
    );

    it.each(["30d", "90d", "365d"] as const)(
      "absent depuis la période rapide %s, déjà assez longue",
      (preset) => {
        const { hook } = setup({
          timeRange: { type: "preset", preset },
          timeStep: "jour",
        });
        expect(hook.result.current.emptyAction).toBeNull();
      }
    );

    it("absent pour une période personnalisée, même courte", () => {
      const { hook } = setup({
        timeRange: {
          type: "custom",
          custom: { startDate: "2026-01-01", endDate: "2026-01-03" },
        },
        timeStep: "heure",
      });
      expect(hook.result.current.emptyAction).toBeNull();
    });

    it("absent en mode historique", () => {
      const { hook } = setup(
        { timeRange: WEEK, timeStep: "heure" },
        { locked: true }
      );
      expect(hook.result.current.emptyAction).toBeNull();
    });

    it("depuis Chaque mesure sur 24 h : 30 jours sans changer les valeurs (limite 60 j)", () => {
      const { hook, onApply } = setup({
        timeRange: { type: "preset", preset: "24h" },
        timeStep: "instantane",
      });
      act(() => hook.result.current.emptyAction!.onClick());
      expect(onApply).toHaveBeenLastCalledWith({
        timeRange: { type: "preset", preset: "30d" },
        timeStep: "instantane",
      });
      expect(hook.result.current.notice).toBeNull();
    });
  });
});
