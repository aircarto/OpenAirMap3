import { describe, expect, it, vi } from "vitest";
import {
  COMPARISON_LOAD_ERROR,
  createLoadComparisonDataHandler,
} from "../comparisonHandlers";
import { DataServiceFactory } from "../../../../services/DataServiceFactory";
import type { ComparisonState, StationInfo } from "../../../../types";

vi.mock("../../../../services/DataServiceFactory", () => ({
  DataServiceFactory: { getService: vi.fn() },
}));

const station = { id: "FR001", name: "Station", source: "atmoRef" } as StationInfo;
const other = { id: "FR002", name: "Autre", source: "atmoRef" } as StationInfo;

/** setState qui applique les mises à jour sur un état local, pour les lire ensuite. */
const createStateHolder = () => {
  const holder = {
    state: { comparisonData: {} } as unknown as ComparisonState,
    setState: vi.fn((update: unknown) => {
      holder.state =
        typeof update === "function"
          ? (update as (prev: ComparisonState) => ComparisonState)(holder.state)
          : (update as ComparisonState);
    }),
  };
  return holder;
};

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

  it("affiche les stations chargées quand une seule station échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchHistoricalData = vi.fn((params: { stationId: string }) =>
      params.stationId === "FR002"
        ? Promise.reject(new Error("API indisponible"))
        : Promise.resolve([{ value: 10 }])
    );
    vi.mocked(DataServiceFactory.getService).mockReturnValue({
      fetchHistoricalData,
    } as never);
    const holder = createStateHolder();
    const load = createLoadComparisonDataHandler(holder.setState as never);

    await load([station, other], "pm25", { type: "preset", preset: "24h" }, "heure");

    expect(holder.state.error).toBeNull();
    expect(holder.state.comparisonData.pm25).toEqual({ FR001: [{ value: 10 }] });
    expect(holder.state.failedStationIds).toEqual(["FR002"]);
    expect(holder.state.loading).toBe(false);
  });

  it("signale une erreur quand toutes les stations échouent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(DataServiceFactory.getService).mockReturnValue({
      fetchHistoricalData: vi.fn(() => Promise.reject(new Error("API indisponible"))),
    } as never);
    const holder = createStateHolder();
    const load = createLoadComparisonDataHandler(holder.setState as never);

    await load([station, other], "pm25", { type: "preset", preset: "24h" }, "heure");

    expect(holder.state.error).toBe(COMPARISON_LOAD_ERROR);
    expect(holder.state.failedStationIds).toEqual([]);
    expect(holder.state.loading).toBe(false);
  });
});
