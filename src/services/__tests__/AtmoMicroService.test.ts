import { describe, it, expect, vi, beforeEach } from "vitest";
import { AtmoMicroService } from "../AtmoMicroService";

const baseParams = {
  pollutant: "pm25",
  timeStep: "quartHeure",
  sources: ["atmoMicro"],
};

const buildSite = (overrides = {}) => ({
  id_site: 101,
  nom_site: "Capteur Quartier",
  type_site: "urbain",
  influence: "Résidentiel",
  lon: 5.3698,
  lat: 43.2965,
  code_station_commun: "13",
  date_debut_site: "2024-01-01T00:00:00Z",
  date_fin_site: null,
  variables: "PM2.5, PM10",
  modele_capteur: "SDS011",
  ...overrides,
});

const buildMeasure = (overrides = {}) => ({
  id_site: 101,
  nom_site: "Capteur Quartier",
  lat: 43.297,
  lon: 5.3701,
  time: "2025-02-15T10:15:00Z",
  unite: "µg/m³",
  valeur: 10.5,
  valeur_brute: 14.2,
  valeur_ref: 12.1,
  aggregation: "quart-horaire",
  ...overrides,
});

describe("AtmoMicroService", () => {
  let service: AtmoMicroService;

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC", "false");
    (AtmoMicroService as any).sitesCache = null;
    (AtmoMicroService as any).lastSitesFetch = 0;
    (AtmoMicroService as any).sitesFetchPromise = null;
    service = new AtmoMicroService();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("retourne un tableau vide pour un polluant non supporté", async () => {
    const makeRequestSpy = vi.spyOn(service as any, "makeRequest");

    const result = await service.fetchData({
      ...baseParams,
      pollutant: "h2s",
    });

    expect(result).toEqual([]);
    expect(makeRequestSpy).not.toHaveBeenCalled();
  });

  it("retourne un tableau vide pour un pas de temps non supporté", async () => {
    const makeRequestSpy = vi.spyOn(service as any, "makeRequest");

    const result = await service.fetchData({
      ...baseParams,
      timeStep: "jour",
    });

    expect(result).toEqual([]);
    expect(makeRequestSpy).not.toHaveBeenCalled();
  });

  it("transforme sites et mesures en appareils de mesure enrichis", async () => {
    const sitesResponse = [buildSite()];
    const measuresResponse = [buildMeasure()];

    const makeRequestSpy = vi
      .spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce(sitesResponse) // fetchSites
      .mockResolvedValueOnce(measuresResponse); // fetchMeasures

    const result = await service.fetchData(baseParams);

    expect(makeRequestSpy).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(1);

    const device = result[0];
    expect(device).toMatchObject({
      id: "101",
      name: "Capteur Quartier",
      latitude: 43.297,
      longitude: 5.3701,
      source: "atmoMicro",
      pollutant: "pm25",
      value: 12.1, // valeur_ref utilisée pour quart-horaire
      unit: "µg/m³",
      status: "active",
      address: "Capteur Quartier, Résidentiel",
      departmentId: "13",
      has_correction: true,
      corrected_value: 10.5,
      raw_value: 14.2,
    });
    expect(device).toHaveProperty("qualityLevel", "moyen");
    expect(service.isMeasuresUnavailableIncident()).toBe(false);
  });

  it("ajoute un device inactif lorsque le site n'a pas de mesure", async () => {
    const sitesResponse = [buildSite(), buildSite({ id_site: 202, nom_site: "Site Sans Mesure" })];
    const measuresResponse = [buildMeasure()];

    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce(sitesResponse)
      .mockResolvedValueOnce(measuresResponse);

    const result = await service.fetchData(baseParams);

    const inactiveDevice = result.find((device) => device.id === "202");
    expect(inactiveDevice).toBeTruthy();
    expect(inactiveDevice).toMatchObject({
      id: "202",
      name: "Site Sans Mesure",
      status: "inactive",
      value: 0,
      qualityLevel: "default",
    });
  });

  it("garde les sites en inactif et active l'incident quand mesures/dernieres renvoie 204 (null)", async () => {
    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce([buildSite()])
      .mockResolvedValueOnce(null);

    const result = await service.fetchData(baseParams);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "101",
      status: "inactive",
      value: 0,
      qualityLevel: "default",
    });
    expect(service.isMeasuresUnavailableIncident()).toBe(true);
  });

  it("oublie l'incident précédent quand le pas de temps n'est pas supporté", async () => {
    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce([buildSite()])
      .mockResolvedValueOnce(null);
    await service.fetchData(baseParams);
    expect(service.isMeasuresUnavailableIncident()).toBe(true);

    await service.fetchData({ ...baseParams, timeStep: "jour" });
    expect(service.isMeasuresUnavailableIncident()).toBe(false);
  });

  it("garde les sites en inactif et active l'incident quand mesures/dernieres renvoie un tableau vide", async () => {
    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce([buildSite()])
      .mockResolvedValueOnce([]);

    const result = await service.fetchData(baseParams);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "101",
      status: "inactive",
      value: 0,
      qualityLevel: "default",
    });
    expect(service.isMeasuresUnavailableIncident()).toBe(true);
  });

  it("garde les sites en inactif si mesures/dernieres echoue (ex: erreur HTTP)", async () => {
    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce([buildSite()])
      .mockRejectedValueOnce(new Error("HTTP error! status: 503"));

    const result = await service.fetchData(baseParams);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "101",
      status: "inactive",
      value: 0,
      qualityLevel: "default",
    });
    expect(service.isMeasuresUnavailableIncident()).toBe(true);
  });

  it("n'annonce aucune correction en infrahoraire (valeur corrigée absente de l'API)", async () => {
    // En agrégation `brute` et `quart-horaire`, l'API renvoie toujours
    // valeur: null et valeur_ref = valeur_brute.
    vi.spyOn(service as any, "makeRequest")
      .mockResolvedValueOnce([buildSite()])
      .mockResolvedValueOnce([
        buildMeasure({ valeur: null, valeur_ref: 14.2, valeur_brute: 14.2 }),
      ]);

    const result = await service.fetchData(baseParams);

    expect(result[0]).toMatchObject({
      value: 14.2,
      has_correction: false,
      raw_value: 14.2,
    });
    expect(result[0].corrected_value).toBeUndefined();
  });

  it("n'annonce pas de correction quand valeur_brute est absente de la réponse", () => {
    // Les appels avec valeur_brute=false omettent le champ : `undefined !== null`
    // faisait passer la mesure pour corrigée alors que rien ne l'atteste.
    const resolve = (measure: any, aggregation: string) =>
      (service as any).resolveMeasureValues(measure, aggregation);

    expect(resolve({ valeur: null, valeur_ref: 9 }, "quart-horaire")).toEqual({
      displayValue: 9,
      correctedValue: undefined,
      rawValue: undefined,
      hasCorrection: false,
    });

    expect(resolve({ valeur: 7, valeur_ref: 7 }, "horaire")).toEqual({
      displayValue: 7,
      correctedValue: 7,
      rawValue: undefined,
      hasCorrection: true,
    });
  });

  it("exclut un site avec code_station_commun FRxxxxx quand le flag QAQC est actif", async () => {
    vi.stubEnv("NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC", "true");
    vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});

    const qaqcSite = buildSite({
      id_site: 308,
      nom_site: "Gap Commanderie",
      code_station_commun: "FR24033",
      lat: 44.555239,
      lon: 6.073149,
    });
    const normalSite = buildSite();
    const qaqcMeasure = buildMeasure({
      id_site: 308,
      nom_site: "Gap Commanderie",
      lat: 44.555239,
      lon: 6.073149,
    });
    const normalMeasure = buildMeasure();

    // Promise.all : sites (cache), mesures, stations AtmoRef — routage par URL
    vi.spyOn(service as any, "makeRequest").mockImplementation((url: string) => {
      if (url.includes("/sites")) {
        return Promise.resolve([qaqcSite, normalSite]);
      }
      if (url.includes("/mesures/dernieres")) {
        return Promise.resolve([qaqcMeasure, normalMeasure]);
      }
      if (url.includes("/stations")) {
        return Promise.resolve({ stations: [] });
      }
      throw new Error(`URL non mockée: ${url}`);
    });

    const result = await service.fetchData(baseParams);

    expect(result.map((d) => d.id)).toEqual(["101"]);
  });
});








