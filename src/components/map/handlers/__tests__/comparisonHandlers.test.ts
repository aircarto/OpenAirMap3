import { describe, expect, it, vi } from "vitest";
import { createLoadComparisonDataHandler } from "../comparisonHandlers";
import { DataServiceFactory } from "../../../../services/DataServiceFactory";
import type { ComparisonState, StationInfo } from "../../../../types";

vi.mock("../../../../services/DataServiceFactory", () => ({
  DataServiceFactory: { getService: vi.fn() },
}));

const station = { id: "FR001", name: "Station", source: "atmoRef" } as StationInfo;

describe("createLoadComparisonDataHandler", () => {
  it("garde le dernier polluant demandé même si l'ancien répond après", async () => {
    let resolvePm25: (points: unknown[]) => void = () => undefined;
    const fetchHistoricalData = vi.fn((params: { pollutant: string }) =>
      params.pollutant === "pm25"
        ? new Promise<unknown[]>((resolve) => {
            resolvePm25 = resolve;
          })
        : Promise.resolve([{ value: 10 }])
    );
    vi.mocked(DataServiceFactory.getService).mockReturnValue({
      fetchHistoricalData,
    } as never);

    let state = { comparisonData: {} } as unknown as ComparisonState;
    const setState = vi.fn((update: unknown) => {
      state =
        typeof update === "function"
          ? (update as (prev: ComparisonState) => ComparisonState)(state)
          : (update as ComparisonState);
    });
    const load = createLoadComparisonDataHandler(setState as never);
    const range = { type: "preset", preset: "24h" };

    const first = load([station], "pm25", range, "heure");
    await load([station], "pm10", range, "heure");
    resolvePm25([{ value: 99 }]);
    await first;

    expect(state.selectedPollutant).toBe("pm10");
    expect(Object.keys(state.comparisonData)).toEqual(["pm10"]);
    expect(state.loading).toBe(false);
  });
});
