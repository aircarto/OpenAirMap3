import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NebuleAirService } from "../NebuleAirService";

const baseParams = {
  pollutant: "pm25",
  timeStep: "quartHeure",
  sources: ["nebuleair"],
};

const buildSensor = (overrides: Partial<Record<string, any>> = {}) => {
  const now = new Date().toISOString();
  return {
    sensorId: "neb-001",
    time: now,
    timeUTC: now,
    latitude: "43.2965",
    longitude: "5.3698",
    displayMap: true,
    PM25: "8.2",
    PM25_qh: "12.4",
    PM25_h: "13.1",
    PM10: "20.5",
    COV: "-1",
    wifi_signal: "-70",
    AtmoSud: false,
    last_seen_sec: 120,
    connected: true,
    check_token: false,
    room: null,
    etage: null,
    ...overrides,
  };
};

describe("NebuleAirService", () => {
  let service: NebuleAirService;

  beforeEach(() => {
    // Reinitialiser le cache statique pour isoler les tests.
    (NebuleAirService as any).sensorsMetadataCache = null;
    (NebuleAirService as any).lastMetadataFetch = 0;
    (NebuleAirService as any).metadataFetchPromise = null;
    (NebuleAirService as any).historyCache.clear();
    service = new NebuleAirService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("historique partagé entre polluants", () => {
    const period = {
      timeStep: "heure",
      startDate: "2026-12-28T00:00:00Z",
      endDate: "2026-12-28T23:00:00Z",
      sensorsMetadata: [buildSensor()] as any,
    };
    const history = {
      "neb-001": [{ time: "2026-12-28T10:00:00Z", PM1: 3, PM25: 8, PM10: 20 }],
    };

    it("changer de polluant ne retélécharge pas la même période", async () => {
      const request = vi
        .spyOn(service as any, "makeRequest")
        .mockResolvedValue(history);

      const [pm25, pm10] = await Promise.all([
        service.fetchTemporalData({ ...period, pollutant: "pm25" }),
        service.fetchTemporalData({ ...period, pollutant: "pm10" }),
      ]);

      expect(request).toHaveBeenCalledTimes(1);
      expect(pm25[0].devices[0].value).toBe(8);
      expect(pm10[0].devices[0].value).toBe(20);
    });

    it("redemande la période une fois le délai passé", async () => {
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      const request = vi
        .spyOn(service as any, "makeRequest")
        .mockResolvedValue(history);

      await service.fetchTemporalData({ ...period, pollutant: "pm25" });
      now.mockReturnValue(1_000_000 + 5 * 60 * 1000);
      await service.fetchTemporalData({ ...period, pollutant: "pm25" });

      expect(request).toHaveBeenCalledTimes(2);
    });

    it("ne garde pas un échec", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const request = vi
        .spyOn(service as any, "makeRequest")
        .mockRejectedValueOnce(new Error("panne"))
        .mockResolvedValue(history);

      await service
        .fetchTemporalData({ ...period, pollutant: "pm25" })
        .catch(() => []);
      const points = await service.fetchTemporalData({
        ...period,
        pollutant: "pm25",
      });

      expect(request).toHaveBeenCalledTimes(2);
      expect(points).toHaveLength(1);
    });
  });

  it("retourne un tableau vide pour un polluant non supporté", async () => {
    const fetchSpy = vi.spyOn(service as any, "fetchSensorsData");

    const result = await service.fetchData({
      ...baseParams,
      pollutant: "so2",
    });

    expect(result).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("retourne un tableau vide pour un pas de temps non supporté", async () => {
    const fetchSpy = vi.spyOn(service as any, "fetchSensorsData");

    const result = await service.fetchData({
      ...baseParams,
      timeStep: "mois",
    });

    expect(result).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("transforme les capteurs NebuleAir en MeasurementDevice actifs", async () => {
    vi.spyOn(service as any, "fetchSensorsData").mockResolvedValue([
      buildSensor(),
    ]);

    const result = await service.fetchData(baseParams);

    expect(result).toHaveLength(1);
    const device = result[0];

    expect(device).toMatchObject({
      id: "neb-001",
      name: "NebuleAir neb-001",
      latitude: 43.2965,
      longitude: 5.3698,
      source: "nebuleair",
      pollutant: "pm25",
      value: 12.4,
      unit: "µg/m³",
      status: "active",
      qualityLevel: "moyen",
    });
  });

  it("qualifie sur la valeur brute, comme les autres sources (6,4 > seuil bon de 6)", async () => {
    vi.spyOn(service as any, "fetchSensorsData").mockResolvedValue([
      buildSensor({ PM25_qh: "6.4" }),
    ]);

    const [device] = await service.fetchData(baseParams);

    expect(device).toMatchObject({ value: 6.4, qualityLevel: "moyen" });
  });

  it("crée un device inactif quand la donnée est obsolète ou absente", async () => {
    vi.spyOn(service as any, "fetchSensorsData").mockResolvedValue([
      buildSensor({
        sensorId: "neb-old",
        time: "2020-01-01T00:00:00Z",
        PM25_qh: "12.4",
      }),
    ]);

    const result = await service.fetchData(baseParams);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "neb-old",
      status: "inactive",
      value: 0,
      qualityLevel: "default",
    });
  });
});








