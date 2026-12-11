import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useAirQualityData } from "../useAirQualityData";
import { DataServiceFactory } from "../../services/DataServiceFactory";
import type { MeasurementDevice } from "../../types";

vi.mock("../../services/DataServiceFactory", () => ({
  DataServiceFactory: {
    getServices: vi.fn(),
    getService: vi.fn(),
  },
}));

const mobileAirDevice = (
  sensorId: string,
  sessionId: number,
  extras?: Partial<MeasurementDevice>
): MeasurementDevice & {
  mobileAirRoute: { sensorId: string; sessionId: number };
} =>
  ({
    id: `${sensorId}-session-${sessionId}`,
    name: `Parcours ${sensorId}`,
    latitude: 43.3,
    longitude: 5.4,
    source: "mobileair",
    pollutant: "pm25",
    value: 10,
    unit: "µg/m³",
    timestamp: "2026-09-25T10:00:00Z",
    status: "active",
    qualityLevel: "bon",
    mobileAirRoute: { sensorId, sessionId },
    ...extras,
  }) as MeasurementDevice & {
    mobileAirRoute: { sensorId: string; sessionId: number };
  };

// Listes stables : le hook réagit à chaque nouvelle référence.
const ATMOREF_ONLY = ["atmoRef"];
const NO_SENSORS: string[] = [];
const NO_PERIODS = {};

describe("useAirQualityData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([]);
  });

  it("active atmoMicroOutage et conserve les devices AtmoMicro inactifs quand mesures/dernieres est indisponible", async () => {
    const mockAtmoMicroService = {
      fetchData: vi
        .fn()
        .mockResolvedValue([
          {
            id: "101",
            name: "Capteur Quartier",
            latitude: 43.2965,
            longitude: 5.3698,
            source: "atmoMicro",
            pollutant: "pm25",
            value: 0,
            unit: "µg/m³",
            timestamp: "2025-02-15T10:15:00Z",
            status: "inactive",
          },
        ]),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(true),
    };

    vi.mocked(DataServiceFactory.getServices).mockReturnValue([
      mockAtmoMicroService as any,
    ]);

    const { result } = renderHook(() =>
      useAirQualityData({
        selectedPollutant: "pm25",
        selectedSources: ["atmoMicro"],
        selectedTimeStep: "heure",
        autoRefreshEnabled: false,
      })
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.atmoMicroOutage).toBe(true);
    expect(result.current.devices).toHaveLength(1);
    expect(result.current.devices[0]).toMatchObject({
      source: "atmoMicro",
      status: "inactive",
      value: 0,
    });
  });

  it("conserve les sessions des autres capteurs lors d’un refetch partiel MobileAir", async () => {
    const deviceA1 = mobileAirDevice("sensor-a", 1);
    const deviceB1 = mobileAirDevice("sensor-b", 1);
    const deviceA2 = mobileAirDevice("sensor-a", 2, { value: 22 });

    const fetchData = vi
      .fn()
      .mockResolvedValueOnce([deviceA1, deviceB1])
      .mockResolvedValueOnce([deviceA2]);

    vi.mocked(DataServiceFactory.getService).mockReturnValue({
      fetchData,
      clearRoutes: vi.fn(),
    } as any);

    const period = {
      startDate: "2026-09-18T00:00:00Z",
      endDate: "2026-09-25T00:00:00Z",
    };

    const { result, rerender } = renderHook(
      (props: {
        partialSensors: string[];
        partialToken: number;
        sensorPeriods: Record<string, typeof period>;
      }) =>
        useAirQualityData({
          selectedPollutant: "pm25",
          // Mode mobilité : mobileair hors selectedSources (cas qui révélait le bug)
          selectedSources: [],
          selectedTimeStep: "heure",
          autoRefreshEnabled: false,
          selectedMobileAirSensors: ["sensor-a", "sensor-b"],
          mobileAirPeriod: period,
          mobileAirSensorPeriods: props.sensorPeriods,
          mobileAirPartialRefetchSensors: props.partialSensors,
          mobileAirPartialRefetchToken: props.partialToken,
        }),
      {
        initialProps: {
          partialSensors: [] as string[],
          partialToken: 0,
          sensorPeriods: {} as Record<string, typeof period>,
        },
      }
    );

    await waitFor(() => {
      expect(result.current.devices).toHaveLength(2);
    });

    expect(
      result.current.devices.map(
        (d) =>
          (d as MeasurementDevice & { mobileAirRoute?: { sensorId: string } })
            .mobileAirRoute?.sensorId
      )
    ).toEqual(expect.arrayContaining(["sensor-a", "sensor-b"]));

    await act(async () => {
      rerender({
        partialSensors: ["sensor-a"],
        partialToken: 1,
        sensorPeriods: {
          "sensor-a": {
            startDate: "2026-09-20T00:00:00Z",
            endDate: "2026-09-25T00:00:00Z",
          },
        },
      });
    });

    await waitFor(() => {
      expect(fetchData).toHaveBeenCalledTimes(2);
      const sensorIds = result.current.devices.map(
        (d) =>
          (d as MeasurementDevice & { mobileAirRoute?: { sensorId: string } })
            .mobileAirRoute?.sensorId
      );
      expect(sensorIds).toContain("sensor-b");
      expect(sensorIds).toContain("sensor-a");
    });

    const deviceA = result.current.devices.find(
      (d) =>
        (d as MeasurementDevice & { mobileAirRoute?: { sensorId: string } })
          .mobileAirRoute?.sensorId === "sensor-a"
    );
    expect(deviceA?.value).toBe(22);
    expect(result.current.devices).toHaveLength(2);

    // Le 2e appel doit être partiel (un seul capteur)
    expect(fetchData.mock.calls[1][0]).toMatchObject({
      selectedSensors: ["sensor-a"],
      mobileAirPartialReplace: true,
    });
  });

  it("ne charge qu'une fois au montage avec l'auto-refresh actif", async () => {
    const service = {
      fetchData: vi.fn().mockResolvedValue([]),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);

    const { result } = renderHook(() =>
      useAirQualityData({
        selectedPollutant: "pm25",
        selectedSources: ATMOREF_ONLY,
        selectedTimeStep: "heure",
        // Comme dans l'application : des références stables d'un rendu à l'autre
        selectedMobileAirSensors: NO_SENSORS,
        mobileAirPartialRefetchSensors: NO_SENSORS,
        mobileAirSensorPeriods: NO_PERIODS,
        autoRefreshEnabled: true,
      })
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(service.fetchData).toHaveBeenCalledTimes(1);
  });

  it("ignore la réponse tardive d'un polluant abandonné", async () => {
    const device = (pollutant: string): MeasurementDevice => ({
      id: "FR001",
      name: "Station",
      latitude: 43.3,
      longitude: 5.4,
      source: "atmoRef",
      pollutant,
      value: 10,
      unit: "µg/m³",
      timestamp: "2026-12-10T10:00:00Z",
      status: "active",
    });
    let resolvePm25: (devices: MeasurementDevice[]) => void = () => undefined;
    const service = {
      fetchData: vi.fn((params: { pollutant: string }) =>
        params.pollutant === "pm25"
          ? new Promise<MeasurementDevice[]>((resolve) => {
              resolvePm25 = resolve;
            })
          : Promise.resolve([device(params.pollutant)])
      ),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);

    const { result, rerender } = renderHook(
      ({ pollutant }) =>
        useAirQualityData({
          selectedPollutant: pollutant,
          selectedSources: ATMOREF_ONLY,
          selectedTimeStep: "heure",
          autoRefreshEnabled: false,
        }),
      { initialProps: { pollutant: "pm25" } }
    );

    rerender({ pollutant: "pm10" });
    await waitFor(() => {
      expect(result.current.devices[0]?.pollutant).toBe("pm10");
    });

    await act(async () => {
      resolvePm25([device("pm25")]);
    });

    expect(result.current.devices).toHaveLength(1);
    expect(result.current.devices[0].pollutant).toBe("pm10");
    expect(result.current.loading).toBe(false);
  });
});
