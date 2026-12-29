// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWhatsNew, type UseWhatsNewOptions } from "../useWhatsNew";
import type { WhatsNewEntry } from "../../config/whatsNew/types";
import {
  readSeenWhatsNew,
  writeSeenWhatsNew,
} from "../../config/whatsNew/whatsNewStorage";

const DELAY = 100;

const ENTRIES: WhatsNewEntry[] = [
  { id: "a-venir", date: "2026-12-01", version: null, important: true, category: "feature" },
  { id: "importante", date: "2026-11-30", version: "4.0.0", important: true, category: "feature" },
  { id: "mineure", date: "2026-11-30", version: "4.0.0", important: false, category: "fix" },
];

const setup = (overrides: Partial<UseWhatsNewOptions> = {}) =>
  renderHook((props: UseWhatsNewOptions) => useWhatsNew(props), {
    initialProps: {
      isTourActive: false,
      isBlocked: false,
      entries: ENTRIES,
      includeUnreleased: false,
      autoOpenDelayMs: DELAY,
      ...overrides,
    },
  });

describe("useWhatsNew", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("premier passage : tout est marqué vu, pas d'ouverture", () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(DELAY * 2);
    });

    expect(result.current.isOpen).toBe(false);
    expect(result.current.unseenCount).toBe(0);
    expect(readSeenWhatsNew()).toEqual(["importante", "mineure"]);
  });

  it("ancien visiteur v3 (tutoriel v3 enregistré) : toute la v4 est nouvelle, ouverture auto", () => {
    localStorage.setItem(
      "openairmap-tours-completed",
      JSON.stringify({ app_overview: { completedAt: "2026-10-01T00:00:00Z", skipped: true } })
    );
    const { result } = setup();

    expect(result.current.unseenCount).toBe(2);
    expect(result.current.isAutoOpenPending).toBe(true);
    expect(readSeenWhatsNew()).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(DELAY);
    });

    expect(result.current.isOpen).toBe(true);
    expect(result.current.isAutoOpenPending).toBe(false);

    act(() => {
      result.current.close();
    });
    expect(result.current.unseenCount).toBe(0);
  });

  it("nouveau visiteur : rien en attente, les tutoriels ne sont pas bloqués", () => {
    const { result } = setup();
    expect(result.current.isAutoOpenPending).toBe(false);
  });

  it("ouvre automatiquement pour une nouveauté importante non vue", () => {
    writeSeenWhatsNew(["mineure"]);
    const { result } = setup();

    expect(result.current.unseenCount).toBe(1);
    expect(result.current.isOpen).toBe(false);

    act(() => {
      vi.advanceTimersByTime(DELAY);
    });

    expect(result.current.isOpen).toBe(true);
  });

  it("n'ouvre pas pour une nouveauté non importante, mais la compte", () => {
    writeSeenWhatsNew(["importante"]);
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(DELAY * 2);
    });

    expect(result.current.isOpen).toBe(false);
    expect(result.current.unseenCount).toBe(1);
  });

  it("attend la fin du tour guidé et la fermeture des autres modales", () => {
    writeSeenWhatsNew([]);
    const { result, rerender } = setup({ isTourActive: true });

    act(() => {
      vi.advanceTimersByTime(DELAY * 2);
    });
    expect(result.current.isOpen).toBe(false);

    rerender({
      isTourActive: false,
      isBlocked: true,
      entries: ENTRIES,
      includeUnreleased: false,
      autoOpenDelayMs: DELAY,
    });
    act(() => {
      vi.advanceTimersByTime(DELAY * 2);
    });
    expect(result.current.isOpen).toBe(false);

    rerender({
      isTourActive: false,
      isBlocked: false,
      entries: ENTRIES,
      includeUnreleased: false,
      autoOpenDelayMs: DELAY,
    });
    act(() => {
      vi.advanceTimersByTime(DELAY);
    });
    expect(result.current.isOpen).toBe(true);
  });

  it("fermer marque tout comme vu et ne rouvre pas", () => {
    writeSeenWhatsNew([]);
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(DELAY);
    });
    act(() => {
      result.current.close();
    });
    act(() => {
      vi.advanceTimersByTime(DELAY * 2);
    });

    expect(result.current.isOpen).toBe(false);
    expect(result.current.unseenCount).toBe(0);
    expect(readSeenWhatsNew()).toEqual(["importante", "mineure"]);
  });

  it("préprod : affiche les entrées non publiées en premier groupe", () => {
    const { result } = setup({ includeUnreleased: true });

    expect(result.current.groups.map((g) => g.version)).toEqual([null, "4.0.0"]);
  });

  it("ouverture manuelle", () => {
    const { result } = setup();

    act(() => {
      result.current.open();
    });

    expect(result.current.isOpen).toBe(true);
  });
});
