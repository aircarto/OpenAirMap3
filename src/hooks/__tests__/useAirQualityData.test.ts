// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
const ATMOMICRO_ONLY = ["atmoMicro"];
const NO_SENSORS: string[] = [];
const NO_PERIODS = {};

describe("useAirQualityData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([]);
  });

  it("active atmoMicroOutage et conserve les devices AtmoMicro inactifs quand les dernières mesures sont indisponibles", async () => {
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

  it("garde atmoMicroOutage pendant le rechargement tant que la panne continue", async () => {
    let release: (devices: MeasurementDevice[]) => void = () => {};
    const service = {
      fetchData: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockImplementationOnce(
          () =>
            new Promise<MeasurementDevice[]>((resolve) => {
              release = resolve;
            })
        ),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(true),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);

    const seen: boolean[] = [];
    const { result, rerender } = renderHook(
      ({ pollutant }) => {
        const value = useAirQualityData({
          selectedPollutant: pollutant,
          selectedSources: ATMOMICRO_ONLY,
          selectedTimeStep: "heure",
          autoRefreshEnabled: false,
        });
        seen.push(value.atmoMicroOutage);
        return value;
      },
      { initialProps: { pollutant: "pm25" } }
    );
    await waitFor(() => expect(result.current.atmoMicroOutage).toBe(true));

    seen.length = 0;
    rerender({ pollutant: "pm10" });
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(2));
    expect(result.current.loading).toBe(true);
    await act(async () => release([]));
    await waitFor(() => expect(result.current.loading).toBe(false));

    // Un seul passage à false suffirait à annuler la fermeture du bandeau.
    expect(seen).not.toContain(false);
  });

  it("désactive atmoMicroOutage quand l'API est rétablie", async () => {
    const service = {
      fetchData: vi.fn().mockResolvedValue([]),
      isMeasuresUnavailableIncident: vi
        .fn()
        .mockReturnValueOnce(true)
        .mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);

    const { result, rerender } = renderHook(
      ({ pollutant }) =>
        useAirQualityData({
          selectedPollutant: pollutant,
          selectedSources: ATMOMICRO_ONLY,
          selectedTimeStep: "heure",
          autoRefreshEnabled: false,
        }),
      { initialProps: { pollutant: "pm25" } }
    );
    await waitFor(() => expect(result.current.atmoMicroOutage).toBe(true));

    rerender({ pollutant: "pm10" });
    await waitFor(() => expect(result.current.atmoMicroOutage).toBe(false));
  });

  it("active atmoMicroOutage quand AtmoMicro échoue entièrement, puis le désactive si la source est décochée", async () => {
    const service = {
      fetchData: vi.fn().mockRejectedValue(new Error("HTTP error! status: 500")),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);

    const { result, rerender } = renderHook(
      ({ sources }) =>
        useAirQualityData({
          selectedPollutant: "pm25",
          selectedSources: sources,
          selectedTimeStep: "heure",
          autoRefreshEnabled: false,
        }),
      { initialProps: { sources: ATMOMICRO_ONLY } }
    );
    await waitFor(() => expect(result.current.atmoMicroOutage).toBe(true));

    rerender({ sources: NO_SENSORS });
    await waitFor(() => expect(result.current.atmoMicroOutage).toBe(false));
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

  it.each([
    ["live seul", NO_SENSORS],
    // SignalAir coché sans chargement demandé : sortie anticipée du chargement
    ["SignalAir coché", ["signalair"]],
  ])(
    "n'appelle pas le live MobileAir pour NO₂ et retire ses marqueurs (%s)",
    async (_label, sources) => {
      const liveDevice = {
        id: "live-mob-001",
        name: "MobileAir live",
        latitude: 43.3,
        longitude: 5.4,
        source: "mobileair-live",
        pollutant: "pm25",
        value: 12,
        unit: "µg/m³",
        timestamp: "2026-12-21T10:00:00Z",
        status: "active",
      } as MeasurementDevice;
      const liveService = {
        fetchLiveSensors: vi.fn().mockResolvedValue([{ sensorId: "mob-001" }]),
        createLiveDevices: vi.fn().mockReturnValue([liveDevice]),
      };
      vi.mocked(DataServiceFactory.getService).mockReturnValue(
        liveService as any
      );

      const { result, rerender } = renderHook(
        ({ pollutant }) =>
          useAirQualityData({
            selectedPollutant: pollutant,
            selectedSources: sources,
            selectedTimeStep: "instantane",
            autoRefreshEnabled: false,
            selectedMobileAirSensors: NO_SENSORS,
            mobileAirPartialRefetchSensors: NO_SENSORS,
            mobileAirSensorPeriods: NO_PERIODS,
            signalAirOptions: {
              isSourceSelected: sources.includes("signalair"),
              fetchToken: 0,
            } as any,
            mobileAirLiveEnabled: true,
          }),
        { initialProps: { pollutant: "pm25" } }
      );

      await waitFor(() => {
        expect(result.current.mobileAirLiveCount).toBe(1);
      });
      expect(liveService.fetchLiveSensors).toHaveBeenCalledTimes(1);

      rerender({ pollutant: "no2" });
      await waitFor(() => {
        expect(result.current.mobileAirLiveCount).toBe(0);
      });
      expect(liveService.fetchLiveSensors).toHaveBeenCalledTimes(1);
      expect(result.current.loadingSources).not.toContain("mobileair-live");
    }
  );
});

describe("useAirQualityData — actualisation automatique calée sur les créneaux", () => {
  const MINUTE = 60_000;

  const setup = (timeStep: string) => {
    const service = {
      fetchData: vi.fn().mockResolvedValue([]),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);
    const hook = renderHook(() =>
      useAirQualityData({
        selectedPollutant: "pm25",
        selectedSources: ATMOREF_ONLY,
        selectedTimeStep: timeStep,
        selectedMobileAirSensors: NO_SENSORS,
        mobileAirPartialRefetchSensors: NO_SENSORS,
        mobileAirSensorPeriods: NO_PERIODS,
        autoRefreshEnabled: true,
      })
    );
    return { service, hook };
  };

  const advance = async (ms: number) => {
    await act(async () => {
      vi.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // setTimeout reste réel : waitFor s'en sert.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    // Activée à H+02 : l'ancien intervalle d'une heure retombait toujours à H+02.
    vi.setSystemTime(new Date("2026-12-14T10:02:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("heure : recharge à H+08, puis H+20 et H+40, pas avant", async () => {
    const { service } = setup("heure");
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));

    await advance(5 * MINUTE); // 10:07
    expect(service.fetchData).toHaveBeenCalledTimes(1);

    await advance(1 * MINUTE + 5_000); // 10:08:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(2));

    await advance(12 * MINUTE); // 10:20:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(3));

    await advance(20 * MINUTE); // 10:40:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(4));

    await advance(27 * MINUTE); // 11:07:05
    expect(service.fetchData).toHaveBeenCalledTimes(4);
    await advance(1 * MINUTE); // 11:08:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(5));
  });

  it("quart d'heure : recharge 8 min après chaque fin de créneau", async () => {
    const { service } = setup("quartHeure");
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));

    await advance(6 * MINUTE + 5_000); // 10:08:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(2));
    await advance(15 * MINUTE); // 10:23:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(3));
  });

  it("après une veille, une seule actualisation au retour sur l'onglet", async () => {
    const { service } = setup("heure");
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));

    // L'horloge saute de deux heures sans qu'aucun timer n'ait tourné.
    vi.setSystemTime(new Date("2026-12-14T12:31:00.000Z"));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(2));

    // Prochaine échéance : 12:40, pas de rafale pour les échéances manquées.
    await advance(5 * MINUTE); // 12:36
    expect(service.fetchData).toHaveBeenCalledTimes(2);
    await advance(4 * MINUTE + 5_000); // 12:40:05
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(3));
  });

  it("onglet masqué : aucune requête, puis une seule au retour", async () => {
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("visible");
    const { service } = setup("heure");
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));

    visibility.mockReturnValue("hidden");
    await advance(2 * 60 * MINUTE);
    expect(service.fetchData).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(2));
  });

  it("nouvelle période SignalAir de même contenu : pas de second chargement", async () => {
    const service = {
      fetchData: vi.fn().mockResolvedValue([]),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);
    const { rerender } = renderHook(() =>
      useAirQualityData({
        selectedPollutant: "pm25",
        selectedSources: ATMOREF_ONLY,
        selectedTimeStep: "heure",
        // Objet recréé à chaque rendu, comme au changement de créneau.
        signalAirPeriod: { startDate: "2026-12-14", endDate: "2026-12-14" },
        selectedMobileAirSensors: NO_SENSORS,
        mobileAirPartialRefetchSensors: NO_SENSORS,
        mobileAirSensorPeriods: NO_PERIODS,
        autoRefreshEnabled: true,
      })
    );
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));
    await act(async () => rerender());
    expect(service.fetchData).toHaveBeenCalledTimes(1);
  });

  it("désactivée : aucun rechargement périodique", async () => {
    const service = {
      fetchData: vi.fn().mockResolvedValue([]),
      isMeasuresUnavailableIncident: vi.fn().mockReturnValue(false),
    };
    vi.mocked(DataServiceFactory.getServices).mockReturnValue([service as any]);
    renderHook(() =>
      useAirQualityData({
        selectedPollutant: "pm25",
        selectedSources: ATMOREF_ONLY,
        selectedTimeStep: "heure",
        selectedMobileAirSensors: NO_SENSORS,
        mobileAirPartialRefetchSensors: NO_SENSORS,
        mobileAirSensorPeriods: NO_PERIODS,
        autoRefreshEnabled: false,
      })
    );
    await waitFor(() => expect(service.fetchData).toHaveBeenCalledTimes(1));
    await advance(3 * 60 * MINUTE);
    expect(service.fetchData).toHaveBeenCalledTimes(1);
  });
});
