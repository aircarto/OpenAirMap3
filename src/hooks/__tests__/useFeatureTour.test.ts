// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { ensureI18n } from "../../i18n";
import { useFeatureTour } from "../useFeatureTour";
import { markTourCompleted } from "../../config/tours/tourStorage";

type DriverConfig = {
  steps: unknown[];
  onDestroyed?: () => void;
  onHighlighted?: (el: unknown, step: unknown, opts: { driver: unknown }) => void;
};

// Faux driver.js : on pilote les étapes et la fin à la main.
let config: DriverConfig;
let activeIndex = 0;
const fakeDriver = {
  drive: (index = 0) => {
    activeIndex = index;
    config.onHighlighted?.(undefined, undefined, { driver: fakeDriver });
  },
  destroy: () => config.onDestroyed?.(),
  isActive: () => true,
  getActiveIndex: () => activeIndex,
  isLastStep: () => activeIndex === config.steps.length - 1,
};
vi.mock("driver.js", () => ({
  driver: (c: DriverConfig) => {
    config = c;
    return fakeDriver;
  },
}));
vi.mock("../../config/tours/tourStorage", () => ({
  isTourCompleted: vi.fn(() => false),
  markTourCompleted: vi.fn(),
  resetTourCompletion: vi.fn(),
}));
vi.mock("../../services/analyticsService", () => ({
  trackFeatureUsage: vi.fn(),
}));

beforeAll(() => {
  ensureI18n("fr");
});

beforeEach(() => {
  vi.mocked(markTourCompleted).mockClear();
});

describe("useFeatureTour", () => {
  it("mémorise la visite terminée par « Terminer » sur la dernière étape", () => {
    const { result } = renderHook(() => useFeatureTour());
    act(() => result.current.startTour("app_overview"));

    act(() => {
      fakeDriver.drive(config.steps.length - 1);
      fakeDriver.destroy(); // ce que fait driver.js au clic sur « Terminer »
    });

    expect(markTourCompleted).toHaveBeenCalledTimes(1);
    expect(markTourCompleted).toHaveBeenCalledWith("app_overview", false);
  });

  it("ne mémorise rien si la visite est quittée avant la fin", () => {
    const { result } = renderHook(() => useFeatureTour());
    act(() => result.current.startTour("app_overview"));

    act(() => {
      fakeDriver.destroy();
    });

    expect(markTourCompleted).not.toHaveBeenCalled();
  });

  it("ne compte pas deux fois un arrêt par stopTour", () => {
    const { result } = renderHook(() => useFeatureTour());
    act(() => result.current.startTour("app_overview"));
    act(() => fakeDriver.drive(config.steps.length - 1));

    act(() => result.current.stopTour());

    expect(markTourCompleted).toHaveBeenCalledTimes(1);
  });
});
