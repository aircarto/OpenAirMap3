// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useLiveSlot } from "../useLiveSlot";
import {
  buildTimeBarWindow,
  getSlotDataRangeMs,
  isInLiveSlot,
} from "../../utils/mapInstant";

/**
 * La TimeBar doit afficher, comme créneau live, celui des données chargées.
 * Avant : le créneau était calculé une fois à l'ouverture de la page, alors
 * que les données avançaient (actualisation auto, changement de polluant…),
 * et la fenêtre de la TimeBar recalculait son « live » avec l'heure réelle.
 */

// Heure de Paris (TZ fixé dans vitest.config.ts).
const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);

const OPENED_AT = local(14, 10, 20);
const ONE_HOUR_LATER = local(14, 11, 30);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPENED_AT);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useLiveSlot", () => {
  it("à l'ouverture, le créneau live est le dernier créneau terminé", () => {
    const { result } = renderHook(() => useLiveSlot("heure"));
    expect(result.current.liveInstant).toEqual({
      date: "2026-12-14",
      hour: 9,
      minute: 0,
    });
  });

  it("sans nouveau chargement, la TimeBar reste sur le créneau des données affichées", () => {
    const { result, rerender } = renderHook(() => useLiveSlot("heure"));
    const atOpen = result.current.liveInstant;

    vi.setSystemTime(ONE_HOUR_LATER);
    rerender();

    expect(result.current.liveInstant).toBe(atOpen);
  });

  it("après un chargement, le créneau live est celui que les services ont jugé live", () => {
    const { result } = renderHook(() => useLiveSlot("heure"));

    vi.setSystemTime(ONE_HOUR_LATER);
    act(() => result.current.syncLiveClock(ONE_HOUR_LATER));

    // Mesure horaire publiée pour le dernier créneau terminé à 11:30 (fin de créneau).
    const measuredAt = "2026-12-14T10:00:00Z"; // 11:00 à Paris
    expect(isInLiveSlot(measuredAt, "heure", ONE_HOUR_LATER)).toBe(true);
    const { fromMs, toMs } = getSlotDataRangeMs(result.current.liveInstant, "heure");
    expect(Date.parse(measuredAt)).toBeGreaterThan(fromMs);
    expect(Date.parse(measuredAt)).toBeLessThanOrEqual(toMs);
  });

  it("la fenêtre de la TimeBar garde son créneau live même si l'heure réelle a avancé", () => {
    const { result } = renderHook(() => useLiveSlot("heure"));
    vi.setSystemTime(ONE_HOUR_LATER);

    const { liveInstant, liveNow } = result.current;
    const window = buildTimeBarWindow({
      kind: "none",
      timeStep: "heure",
      now: liveNow,
      focus: liveInstant,
    });
    const liveSlot = window.slots[window.liveIndex];
    expect(window.liveIndex).toBe(window.slots.length - 1);
    expect(liveSlot).toMatchObject(liveInstant);

    // Ancien comportement : heure réelle pour la fenêtre, créneau figé pour le
    // focus → aucun créneau marqué live.
    const stale = buildTimeBarWindow({
      kind: "none",
      timeStep: "heure",
      focus: liveInstant,
    });
    expect(stale.liveIndex).toBe(-1);
  });

  it("un chargement dans le même créneau ne change pas les références", () => {
    const { result } = renderHook(() => useLiveSlot("quartHeure"));
    const before = result.current;

    act(() => result.current.syncLiveClock(local(14, 10, 25)));

    expect(result.current.liveInstant).toBe(before.liveInstant);
    expect(result.current.liveNow).toBe(before.liveNow);
  });

  it("au changement de pas de temps, le créneau suit l'heure du dernier chargement", () => {
    const { result, rerender } = renderHook(({ step }) => useLiveSlot(step), {
      initialProps: { step: "heure" },
    });

    vi.setSystemTime(ONE_HOUR_LATER);
    rerender({ step: "quartHeure" });

    // Toujours calé sur 10:20 (ouverture), pas sur 11:30.
    expect(result.current.liveInstant).toEqual({
      date: "2026-12-14",
      hour: 10,
      minute: 0,
    });
  });

  it("syncLiveClock(null) ne change rien (aucun chargement encore)", () => {
    const { result } = renderHook(() => useLiveSlot("heure"));
    const before = result.current.liveInstant;
    act(() => result.current.syncLiveClock(null));
    expect(result.current.liveInstant).toBe(before);
  });
});
