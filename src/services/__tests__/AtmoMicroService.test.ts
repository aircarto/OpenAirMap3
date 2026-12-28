import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  AtmoMicroService,
  getDailyLatestDelayMinutes,
} from "../AtmoMicroService";
import { setAccessToken } from "../../auth/tokenStore";

const baseParams = {
  pollutant: "pm25",
  timeStep: "quartHeure",
  sources: ["atmoMicro"],
};

const buildDevice = (overrides = {}) => ({
  id: "05C1A382",
  internal_id: 3001,
  name: "Neb-pro104",
  brand: "AirCarto",
  model: "NebuleAir Pro",
  variables: [
    { variable_iso_code: "24", variable_name: "PM 10", scan_interval: null },
    { variable_iso_code: "39", variable_name: "PM 2.5", scan_interval: null },
  ],
  actual_location: "Meyreuil Fauvettes",
  location_id: "103",
  lat: 43.4757,
  lon: 5.4971,
  alt: null,
  ...overrides,
});

const buildLocation = (overrides = {}) => ({
  id: "103",
  name: "Meyreuil Fauvettes",
  typology: "Périurbaine",
  influence: "Fond",
  lat: 43.4757,
  lon: 5.4971,
  alt: null,
  start_date: "2026-02-06T15:36:37+00:00",
  end_date: null,
  campaigns: [],
  ...overrides,
});

const buildObservation = (overrides = {}) => ({
  id: "05C1A382",
  name: "Neb-pro104",
  location_id: "103",
  location_name: "Meyreuil Fauvettes",
  variable_iso_code: "39",
  variable_name: "PM 2.5",
  time: "2026-09-03T07:45:00+00:00",
  lat: 43.475,
  lon: 5.497,
  value: 10.5,
  value_ref: 12.1,
  value_raw: 14.2,
  unit: "µg/m3",
  ...overrides,
});

/** Signature de la méthode protégée que les tests interceptent. */
type RequestingService = { makeRequest: (url: string) => Promise<unknown> };

/**
 * Route les appels selon l'URL plutôt que selon leur ordre.
 *
 * Le service lance ses trois requêtes en Promise.all : un mock séquentiel
 * (mockResolvedValueOnce) coupleraient les tests à l'ordre d'évaluation.
 */
const mockRoutes = (
  service: AtmoMicroService,
  routes: {
    observations?: unknown | (() => unknown);
    devices?: unknown | (() => unknown);
    locations?: unknown | (() => unknown);
    stations?: unknown | (() => unknown);
  }
) => {
  const resolve = (value: unknown) =>
    typeof value === "function" ? (value as () => unknown)() : value;

  return vi
    .spyOn(service as unknown as RequestingService, "makeRequest")
    .mockImplementation((...args: unknown[]) => {
      const url = String(args[0]);

      if (url.includes("/lists/devices")) {
        return Promise.resolve(resolve(routes.devices ?? []));
      }
      if (url.includes("/lists/locations")) {
        return Promise.resolve(resolve(routes.locations ?? []));
      }
      // Avant /observations : l'URL AtmoRef contient aussi ce segment
      // (`…/observations/stations`).
      if (url.includes("/stations")) {
        return Promise.resolve(
          resolve(routes.stations ?? { stations: [] })
        );
      }
      if (url.includes("/observations")) {
        return Promise.resolve(resolve(routes.observations ?? []));
      }

      throw new Error(`URL non mockée: ${url}`);
    });
};

/** Collecte les URLs passées à makeRequest, pour inspecter les paramètres. */
const requestedUrls = (spy: { mock: { calls: unknown[][] } }): string[] =>
  spy.mock.calls.map((call) => String(call[0]));

describe("AtmoMicroService", () => {
  let service: AtmoMicroService;

  beforeEach(() => {
    // Les tests existants ne couvrent pas le filtre QAQC : le désactiver pour
    // ne pas imposer un mock AtmoRef à chaque cas.
    vi.stubEnv("NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC", "false");
    // Les logs de capteurs écartés ne sortent qu'avec ce flag de diagnostic.
    vi.stubEnv("NEXT_PUBLIC_HISTORICAL_MODE_LOGS", "true");
    setAccessToken(null);
    AtmoMicroService.resetCaches();
    service = new AtmoMicroService();
    // Les logs de capteurs écartés sont volontairement bavards : on les tait
    // ici, tout en pouvant vérifier qu'ils ont bien été émis.
    vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // Le live grise une observation hors du créneau de la TimeBar : l'horloge
    // est placée juste après celle de buildObservation (07:45Z, quart-horaire).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-03T07:50:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    setAccessToken(null);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("garde-fous d'entrée", () => {
    it("retourne un tableau vide pour un polluant non supporté", async () => {
      const spy = mockRoutes(service, {});

      const result = await service.fetchData({
        ...baseParams,
        pollutant: "h2s",
      });

      expect(result).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
    });

    it("retourne un tableau vide pour un pas de temps non supporté", async () => {
      const spy = mockRoutes(service, {});

      const result = await service.fetchData({
        ...baseParams,
        timeStep: "semaine",
      });

      expect(result).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe("correspondances polluant et agrégation", () => {
    it.each([
      ["pm25", "39"],
      ["pm10", "24"],
      ["pm1", "68"],
      ["no2", "03"],
      ["o3", "08"],
      ["so2", "01"],
    ])("traduit %s en code ISO %s", async (pollutant, isoCode) => {
      const spy = mockRoutes(service, {});

      await service.fetchData({ ...baseParams, pollutant });

      const observationUrl = requestedUrls(spy).find((url) =>
        url.includes("/observations/latest")
      );
      expect(observationUrl).toContain(`variable=${isoCode}`);
    });

    it.each([
      ["instantane", "scan", 181],
      ["deuxMin", "scan", 3],
      ["quartHeure", "quarter-hourly", 19],
      ["heure", "hourly", 64],
    ])(
      "traduit le pas de temps %s en agrégation %s (delay=%i)",
      async (timeStep, aggregation, delay) => {
        const spy = mockRoutes(service, {});

        await service.fetchData({ ...baseParams, timeStep });

        const observationUrl = requestedUrls(spy).find((url) =>
          url.includes("/observations/latest")
        );
        expect(observationUrl).toContain(`aggregation=${aggregation}`);
        expect(observationUrl).toContain(`delay=${delay}`);
      }
    );

    describe("pas de temps jour (delay dynamique)", () => {
      afterEach(() => {
        vi.useRealTimers();
      });

      it("traduit jour en agrégation daily avec une fenêtre arrêtée à J-1 00:00 UTC", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-26T15:18:00Z"));
        const spy = mockRoutes(service, {});

        await service.fetchData({ ...baseParams, timeStep: "jour" });

        const observationUrl = requestedUrls(spy).find((url) =>
          url.includes("/observations/latest")
        );
        expect(observationUrl).toContain("aggregation=daily");
        // 25/11 00:00Z → 26/11 15:18Z = 39 h 18 = 2358 min, +1 pour la borne.
        expect(observationUrl).toContain("delay=2359");
      });
    });

    describe("getDailyLatestDelayMinutes", () => {
      const ageOf = (iso: string, now: string) =>
        (new Date(now).getTime() - new Date(iso).getTime()) / 60000;

      it.each([
        "2026-11-26T00:00:00Z",
        "2026-11-26T00:30:00Z",
        "2026-11-26T12:00:00Z",
        "2026-11-26T23:59:59Z",
        "2026-03-01T00:10:00Z", // changement de mois
        "2027-01-01T01:00:00Z", // changement d'année
      ])("inclut J-1 et exclut J-2 à %s", (now) => {
        const delay = getDailyLatestDelayMinutes(new Date(now));
        const today = new Date(now);
        const dayStart = (offset: number) =>
          new Date(
            Date.UTC(
              today.getUTCFullYear(),
              today.getUTCMonth(),
              today.getUTCDate() - offset
            )
          ).toISOString();

        expect(ageOf(dayStart(1), now)).toBeLessThanOrEqual(delay);
        expect(ageOf(dayStart(2), now)).toBeGreaterThan(delay);
        expect(Number.isInteger(delay) && delay > 0).toBe(true);
      });
    });

    it("demande toujours la limite maximale et les valeurs brutes", async () => {
      const spy = mockRoutes(service, {});

      await service.fetchData(baseParams);

      const observationUrl = requestedUrls(spy).find((url) =>
        url.includes("/observations/latest")
      );
      // Le défaut de l'API est 500 et tronque en silence.
      expect(observationUrl).toContain("limit=500000");
      // Sans raw_value, la détection de correction est impossible.
      expect(observationUrl).toContain("include=raw_value,device_model");
      expect(observationUrl).toContain("decimals=1");
    });
  });

  describe("construction des marqueurs", () => {
    it("transforme une observation en appareil de mesure enrichi", async () => {
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: "05C1A382",
        name: "Meyreuil Fauvettes",
        latitude: 43.475,
        longitude: 5.497,
        source: "atmoMicro",
        pollutant: "pm25",
        // value_ref : la meilleure valeur disponible, plus de cascade
        value: 12.1,
        unit: "µg/m3",
        timestamp: "2026-09-03T07:45:00+00:00",
        status: "active",
        qualityLevel: "moyen",
        address: "Meyreuil Fauvettes, Fond",
        has_correction: true,
        corrected_value: 10.5,
        raw_value: 14.2,
      });
      expect(result[0].departmentId).toBe("");
      expect(service.isMeasuresUnavailableIncident()).toBe(false);
    });

    it("utilise l'identifiant capteur, pas le site — deux capteurs sur un même site donnent deux marqueurs", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({ id: "CAPTEUR_A", value_ref: 8 }),
          buildObservation({ id: "CAPTEUR_B", value_ref: 20 }),
        ],
        devices: [
          buildDevice({ id: "CAPTEUR_A" }),
          buildDevice({ id: "CAPTEUR_B" }),
        ],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result.map((device) => device.id).sort()).toEqual([
        "CAPTEUR_A",
        "CAPTEUR_B",
      ]);
      // La dispersion entre capteurs co-localisés reste visible
      expect(result.map((device) => device.value).sort((a, b) => a - b)).toEqual(
        [8, 20]
      );
    });

    it("ajoute un marqueur inactif pour un capteur sans mesure récente", async () => {
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [
          buildDevice(),
          buildDevice({
            id: "SANS_MESURE",
            name: "Neb-999",
            actual_location: "Site Sans Mesure",
            location_id: "999",
          }),
        ],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      const inactive = result.find((device) => device.id === "SANS_MESURE");
      expect(inactive).toMatchObject({
        id: "SANS_MESURE",
        name: "Site Sans Mesure",
        status: "inactive",
        value: 0,
        qualityLevel: "default",
      });
    });

    it("date un capteur gris de sa dernière émission, jamais de l'heure courante", async () => {
      const spy = mockRoutes(service, {
        observations: [],
        devices: [
          buildDevice({ id: "MUET", last_measure: "2025-12-12T18:37:23+00:00" }),
          buildDevice({ id: "INCONNU" }),
        ],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result.find((d) => d.id === "MUET")).toMatchObject({
        timestamp: "2025-12-12T18:37:23+00:00",
        lastEmission: "2025-12-12T18:37:23+00:00",
      });
      const unknown = result.find((d) => d.id === "INCONNU");
      expect(unknown?.timestamp).toBe("");
      expect(unknown?.lastEmission).toBeUndefined();
      expect(requestedUrls(spy)).toContainEqual(
        expect.stringContaining("/lists/devices?last_measure=true")
      );
    });

    it("affiche en gris, et non à 0 actif, une observation sans value_ref (pas de temps « R »)", async () => {
      mockRoutes(service, {
        observations: [buildObservation({ value: null, value_raw: null, value_ref: null })],
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        status: "inactive",
        qualityLevel: "default",
      });
    });

    it("ne garde que les capteurs mesurant la variable demandée", async () => {
      mockRoutes(service, {
        observations: [],
        devices: [
          buildDevice({ id: "MESURE_PM25" }),
          buildDevice({
            id: "SANS_PM25",
            location_id: "500",
            variables: [
              {
                variable_iso_code: "03",
                variable_name: "Dioxyde d'azote (NO2)",
                scan_interval: null,
              },
            ],
          }),
          buildDevice({ id: "SANS_VARIABLES", location_id: "501", variables: [] }),
        ],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result.map((device) => device.id)).toEqual(["MESURE_PM25"]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("[AtmoMicro][EXCLUDED] id=SANS_PM25")
      );
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("[AtmoMicro][EXCLUDED] id=SANS_VARIABLES")
      );
    });

    it("ne journalise pas les capteurs écartés sans le flag de diagnostic", async () => {
      vi.stubEnv("NEXT_PUBLIC_HISTORICAL_MODE_LOGS", "false");
      mockRoutes(service, {
        observations: [],
        devices: [buildDevice({ id: "SANS_VARIABLES", location_id: "501", variables: [] })],
        locations: [buildLocation()],
      });

      await service.fetchData(baseParams);

      expect(console.groupCollapsed).not.toHaveBeenCalled();
      expect(console.log).not.toHaveBeenCalled();
    });
  });

  describe("règle de nom affichable", () => {
    it("préfère location_name quand il est renseigné et que name est null", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            name: null,
            location_name: "Marseille_7_avenue_Andre_Roussin",
          }),
        ],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0].name).toBe("Marseille_7_avenue_Andre_Roussin");
    });

    it("retombe sur name quand location_name est le placeholder 'auto created for device'", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            name: "Neb-139",
            location_name: "auto created for device 103F66F9D108",
          }),
        ],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);
      // Le placeholder interne de l'API ne doit jamais atteindre l'UI
      expect(result[0].name).toBe("Neb-139");
    });

    it("retombe sur l'identifiant quand ni name ni location_name ne sont exploitables", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({ id: "ORPHELIN", name: null, location_name: null }),
        ],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0].name).toBe("ORPHELIN");
    });
  });

  describe("détection de correction", () => {
    it("marque has_correction quand value est renseignée", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({ value: 10.5, value_raw: 14.2, value_ref: 10.5 }),
        ],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0]).toMatchObject({
        has_correction: true,
        corrected_value: 10.5,
        raw_value: 14.2,
      });
    });

    it("ne marque PAS has_correction quand value est null malgré un value_raw présent", async () => {
      // Seul `value` signale une correction, pas la présence d'une valeur brute.
      mockRoutes(service, {
        observations: [
          buildObservation({ value: null, value_raw: 9.4, value_ref: 9.4 }),
        ],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0]).toMatchObject({
        has_correction: false,
        corrected_value: undefined,
        raw_value: 9.4,
        value: 9.4, // value_ref retombe sur la brute
      });
    });
  });

  describe("capteurs non plaçables", () => {
    it("écarte les capteurs sans location_id, avec une raison journalisée", async () => {
      mockRoutes(service, {
        observations: [],
        devices: [buildDevice({ id: "SANS_SITE", location_id: null })],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toEqual([]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining(
          "[AtmoMicro][POST_FILTER_EXCLUDED] id=SANS_SITE"
        )
      );
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("capteur sans location_id")
      );
    });

    it("écarte les capteurs aux coordonnées nulles", async () => {
      mockRoutes(service, {
        observations: [],
        devices: [buildDevice({ id: "SANS_COORD", lat: null, lon: null })],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toEqual([]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("coordonnees invalides dans lists/devices")
      );
    });

    it("écarte une observation aux coordonnées hors bornes, sans la rétrograder en marqueur gris", async () => {
      // Le capteur mesure : l'afficher « inactif » affirmerait le contraire.
      // Faute de position exploitable, il n'est pas affiché du tout.
      mockRoutes(service, {
        observations: [buildObservation({ lat: 999, lon: 5.497 })],
        devices: [buildDevice()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toEqual([]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("coordonnees invalides dans observations/latest")
      );
    });
  });

  describe("jointure influence", () => {
    it("compose l'adresse avec influence quand le site est connu", async () => {
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: [buildLocation({ influence: "Trafic" })],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0].address).toBe("Meyreuil Fauvettes, Trafic");
    });

    it("se limite au nom quand le site est absent de /lists/locations", async () => {
      // Cas fréquent : la route ne couvre qu'une partie des location_id.
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: [],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0].address).toBe("Meyreuil Fauvettes");
    });

    it("se limite au nom quand influence est nulle", async () => {
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: [buildLocation({ influence: null })],
      });

      const result = await service.fetchData(baseParams);
      expect(result[0].address).toBe("Meyreuil Fauvettes");
    });

    it("garde les marqueurs si /lists/locations échoue", async () => {
      mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: () => Promise.reject(new Error("HTTP error! status: 503")),
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0].address).toBe("Meyreuil Fauvettes");
    });
  });

  describe("réponse vide et incidents", () => {
    it("oublie l'incident précédent quand le polluant n'est pas supporté", async () => {
      mockRoutes(service, {
        observations: () => Promise.reject(new Error("HTTP error! status: 503")),
        devices: [buildDevice()],
        locations: [buildLocation()],
      });
      await service.fetchData(baseParams);
      expect(service.isMeasuresUnavailableIncident()).toBe(true);

      await service.fetchData({ ...baseParams, pollutant: "bruit" });
      expect(service.isMeasuresUnavailableIncident()).toBe(false);
    });

    it("traite un 204 (null) comme une réponse valide, SANS incident", async () => {
      mockRoutes(service, {
        observations: null,
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ status: "inactive", value: 0 });
      // « Aucune donnée » n'est pas une panne.
      expect(service.isMeasuresUnavailableIncident()).toBe(false);
    });

    it("traite un tableau vide comme une réponse valide, SANS incident", async () => {
      mockRoutes(service, {
        observations: [],
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ status: "inactive" });
      expect(service.isMeasuresUnavailableIncident()).toBe(false);
    });

    it("lève l'incident sur une erreur HTTP, en gardant les capteurs en inactif", async () => {
      mockRoutes(service, {
        observations: () => Promise.reject(new Error("HTTP error! status: 503")),
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        status: "inactive",
        value: 0,
        qualityLevel: "default",
      });
      expect(service.isMeasuresUnavailableIncident()).toBe(true);
    });

    it("lève l'incident sur un format de réponse inattendu", async () => {
      mockRoutes(service, {
        observations: { unexpected: "shape" },
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(service.isMeasuresUnavailableIncident()).toBe(true);
    });

    it("avertit quand une réponse atteint la limite demandée", () => {
      // Les en-têtes X-Truncated ne sont pas exposés par CORS : la détection se
      // fait sur le nombre de lignes. Le garde-fou est exercé directement plutôt
      // que par un jeu factice, la limite étant désormais de 500 000 lignes.
      const warnIfTruncated = (
        service as unknown as {
          warnIfTruncated: (n: number, limit: number, ctx: string) => boolean;
        }
      ).warnIfTruncated.bind(service);

      expect(warnIfTruncated(500000, 500000, "observations")).toBe(true);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining("réponse probablement tronquée")
      );
    });

    it("reste silencieux quand la réponse tient sous la limite", () => {
      const warnIfTruncated = (
        service as unknown as {
          warnIfTruncated: (n: number, limit: number, ctx: string) => boolean;
        }
      ).warnIfTruncated.bind(service);

      expect(warnIfTruncated(499999, 500000, "observations")).toBe(false);
      expect(console.warn).not.toHaveBeenCalled();
    });

    it("propage l'échec de parsing d'une réponse coupée en cours de transfert", async () => {
      // Au-delà d'une vingtaine de mégaoctets, le serveur répond 200 puis
      // interrompt le flux : le corps JSON est invalide. Cela doit se traduire
      // par un incident, pas par une carte silencieusement vide.
      mockRoutes(service, {
        observations: () =>
          Promise.reject(new SyntaxError("Unexpected end of JSON input")),
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ status: "inactive" });
      expect(service.isMeasuresUnavailableIncident()).toBe(true);
    });
  });

  describe("caches de référentiels", () => {
    it("ne récupère les référentiels qu'une fois pour deux appels", async () => {
      const spy = mockRoutes(service, {
        observations: [buildObservation()],
        devices: [buildDevice()],
        locations: [buildLocation()],
      });

      await service.fetchData(baseParams);
      await service.fetchData(baseParams);

      const urls = requestedUrls(spy);
      expect(urls.filter((url) => url.includes("/lists/devices"))).toHaveLength(1);
      expect(urls.filter((url) => url.includes("/lists/locations"))).toHaveLength(1);
      // Les observations, elles, sont rappelées à chaque fois
      expect(
        urls.filter((url) => url.includes("/observations/latest"))
      ).toHaveLength(2);
    });

    it("ne met pas en cache une réponse non-tableau de lists/devices", async () => {
      let devicesResponse: unknown = "<html>maintenance</html>";
      const spy = mockRoutes(service, {
        observations: [buildObservation()],
        devices: () => devicesResponse,
        locations: [buildLocation()],
      });

      await service.fetchData(baseParams);
      devicesResponse = [buildDevice()];
      await service.fetchData(baseParams);

      // Le second appel refait la requête au lieu de servir une liste vide en cache
      expect(
        requestedUrls(spy).filter((url) => url.includes("/lists/devices"))
      ).toHaveLength(2);
    });

    it("partage le cache entre instances, et resetCaches le vide", async () => {
      const firstSpy = mockRoutes(service, { devices: [buildDevice()] });
      await service.fetchData(baseParams);
      expect(
        requestedUrls(firstSpy).filter((url) => url.includes("/lists/devices"))
      ).toHaveLength(1);

      const otherInstance = new AtmoMicroService();
      const secondSpy = mockRoutes(otherInstance, { devices: [buildDevice()] });
      await otherInstance.fetchData(baseParams);
      expect(
        requestedUrls(secondSpy).filter((url) => url.includes("/lists/devices"))
      ).toHaveLength(0);

      AtmoMicroService.resetCaches();
      await otherInstance.fetchData(baseParams);
      expect(
        requestedUrls(secondSpy).filter((url) => url.includes("/lists/devices"))
      ).toHaveLength(1);
    });
  });

  describe("fetchSiteVariables", () => {
    it("mappe les codes ISO vers les polluants internes et remonte le modèle", async () => {
      mockRoutes(service, {
        devices: [
          buildDevice({
            variables: [
              { variable_iso_code: "24", variable_name: "PM 10", scan_interval: null },
              { variable_iso_code: "39", variable_name: "PM 2.5", scan_interval: null },
              { variable_iso_code: "03", variable_name: "NO2", scan_interval: null },
            ],
          }),
        ],
      });

      const result = await service.fetchSiteVariables("05C1A382");

      expect(Object.keys(result.variables).sort()).toEqual([
        "no2",
        "pm10",
        "pm25",
      ]);
      expect(result.variables.pm25).toMatchObject({
        code_iso: "39",
        en_service: true,
      });
      expect(result.sensorModel).toBe("NebuleAir Pro");
    });

    it("retourne un objet vide pour un capteur inconnu", async () => {
      mockRoutes(service, { devices: [buildDevice()] });

      const result = await service.fetchSiteVariables("INEXISTANT");

      expect(result).toEqual({ variables: {} });
    });

    it("n'émet aucune requête supplémentaire (lecture du cache)", async () => {
      const spy = mockRoutes(service, { devices: [buildDevice()] });

      await service.fetchSiteVariables("05C1A382");
      await service.fetchSiteVariables("05C1A382");

      expect(
        requestedUrls(spy).filter((url) => url.includes("/lists/devices"))
      ).toHaveLength(1);
    });
  });

  describe("fetchSensorTimeStep", () => {
    it("lit scan_interval depuis include=metadata des observations", async () => {
      const spy = mockRoutes(service, {
        observations: [buildObservation({ scan_interval: 60 })],
      });

      const result = await service.fetchSensorTimeStep("05C1A382", "pm25");

      expect(result).toBe(60);
      const url = requestedUrls(spy)[0];
      // La cadence capteur vient des observations, pas de /lists/devices dont
      // le scan_interval par variable n'est presque jamais renseigné.
      expect(url).toContain("include=metadata");
      expect(url).toContain("aggregation=scan");
      expect(url).toContain("device_id=05C1A382");
    });

    it("retourne null quand aucune mesure n'est disponible", async () => {
      mockRoutes(service, { observations: null });

      const result = await service.fetchSensorTimeStep("05C1A382", "pm25");

      expect(result).toBeNull();
    });

    it("retourne null pour un polluant non supporté, sans requête", async () => {
      const spy = mockRoutes(service, {});

      const result = await service.fetchSensorTimeStep("05C1A382", "h2s");

      expect(result).toBeNull();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe("fetchSiteCoordinates", () => {
    it("privilégie les coordonnées de la dernière observation", async () => {
      mockRoutes(service, {
        observations: [buildObservation({ lat: 43.1, lon: 5.2 })],
        devices: [buildDevice({ lat: 40, lon: 4 })],
      });

      const result = await service.fetchSiteCoordinates("05C1A382");

      expect(result).toEqual({ latitude: 43.1, longitude: 5.2 });
    });

    it("se replie sur le référentiel sans mesure récente", async () => {
      mockRoutes(service, {
        observations: null,
        devices: [buildDevice({ lat: 43.4757, lon: 5.4971 })],
      });

      const result = await service.fetchSiteCoordinates("05C1A382");

      expect(result).toEqual({ latitude: 43.4757, longitude: 5.4971 });
    });

    it("retourne null quand le capteur est introuvable", async () => {
      mockRoutes(service, { observations: null, devices: [] });

      const result = await service.fetchSiteCoordinates("INEXISTANT");

      expect(result).toBeNull();
    });
  });

  describe("fetchHistoricalData", () => {
    it("interroge /observations filtré sur le capteur, avec gapfill", async () => {
      const spy = mockRoutes(service, {
        observations: [buildObservation()],
      });

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01",
        endDate: "2026-09-02",
      });

      const url = requestedUrls(spy)[0];
      expect(url).toContain("device_id=05C1A382");
      expect(url).toContain("aggregation=hourly");
      expect(url).toContain("variable=39");
      expect(url).toContain("gapfill=true");
      expect(url).toContain("include=raw_value");
      expect(url).toContain("limit=500000");

      expect(result[0]).toMatchObject({
        timestamp: "2026-09-03T07:45:00+00:00",
        value: 12.1,
        unit: "µg/m3",
        corrected_value: 10.5,
        raw_value: 14.2,
        has_correction: true,
      });
      expect(url).toContain("include=raw_value,corrections_detail");
    });

    it("ajoute corrections_detail et mappe N1/N2 sans authentification", async () => {
      const spy = mockRoutes(service, {
        observations: [
          buildObservation({
            value: 13.27,
            value_ref: 13.27,
            value_raw: 4.1,
            value_n1: 5.66,
            is_n1_applied: true,
            is_n2_applied: true,
          }),
          buildObservation({
            time: "2026-09-03T08:45:00+00:00",
            value: null,
            value_ref: 6.69,
            value_raw: 5.2,
            value_n1: 6.69,
            is_n1_applied: true,
            is_n2_applied: false,
          }),
        ],
      });

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01",
        endDate: "2026-09-02",
      });

      const url = requestedUrls(spy)[0];
      expect(url).toContain("include=raw_value,corrections_detail");

      expect(result[0]).toMatchObject({
        corrected_value: 13.27,
        raw_value: 4.1,
        n1_value: 5.66,
        is_n1_applied: true,
        is_n2_applied: true,
        has_correction: true,
      });
      expect(result[1]).toMatchObject({
        value: 6.69,
        n1_value: 6.69,
        is_n1_applied: true,
        is_n2_applied: false,
        has_correction: false,
      });
      expect(result[1].corrected_value).toBeUndefined();
    });

    it("déduplique les doublons gapfill multi-sites en préférant la mesure réelle", async () => {
      // Capteur déplacé : gapfill renvoie une ligne null (ancien site) et une
      // ligne mesurée (site courant) au même timestamp — cas Neb-033 sur 1 an.
      const time = "2026-08-01T12:00:00+00:00";
      mockRoutes(service, {
        observations: [
          buildObservation({
            time,
            location_id: "loc-ancienne",
            value: null,
            value_ref: null,
            value_raw: null,
          }),
          buildObservation({
            time,
            location_id: "loc-actuelle",
            value: 19.0,
            value_ref: 19.0,
            value_raw: 18.0,
          }),
          buildObservation({
            time: "2026-08-01T13:00:00+00:00",
            location_id: "loc-actuelle",
            value: 21.0,
            value_ref: 21.0,
            value_raw: 20.0,
          }),
          buildObservation({
            time: "2026-08-01T13:00:00+00:00",
            location_id: "loc-ancienne",
            value: null,
            value_ref: null,
            value_raw: null,
          }),
        ],
      });

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-01",
        endDate: "2026-08-02",
      });

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        timestamp: time,
        corrected_value: 19.0,
        raw_value: 18.0,
        has_correction: true,
      });
      expect(result[1]).toMatchObject({
        timestamp: "2026-08-01T13:00:00+00:00",
        corrected_value: 21.0,
        has_correction: true,
      });
    });

    it("conserve les vrais trous de gapfill (une seule ligne null par créneau)", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            time: "2026-08-01T12:00:00+00:00",
            location_id: "loc-a",
            value: null,
            value_ref: null,
            value_raw: null,
          }),
          buildObservation({
            time: "2026-08-01T12:00:00+00:00",
            location_id: "loc-b",
            value: null,
            value_ref: null,
            value_raw: null,
          }),
        ],
      });

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-01",
        endDate: "2026-08-02",
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        timestamp: "2026-08-01T12:00:00+00:00",
        // null et non 0 : le graphique doit afficher un trou.
        value: null,
        raw_value: undefined,
        corrected_value: undefined,
        has_correction: false,
      });
    });

    it("retourne un tableau vide sur 204", async () => {
      mockRoutes(service, { observations: null });

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01",
        endDate: "2026-09-02",
      });

      expect(result).toEqual([]);
    });

    it("retourne un tableau vide pour un pas de temps non supporté", async () => {
      const spy = mockRoutes(service, {});

      const result = await service.fetchHistoricalData({
        siteId: "05C1A382",
        pollutant: "pm25",
        timeStep: "semaine",
        startDate: "2026-09-01",
        endDate: "2026-09-02",
      });

      expect(result).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe("fetchDeviceLocationHistory", () => {
    it("interroge /observations en daily sans gapfill", async () => {
      const spy = mockRoutes(service, {
        observations: [
          buildObservation({
            time: "2025-11-01T00:00:00+00:00",
            location_id: "loc-a",
            location_name: "auto created for device 05C1A382",
            lat: 43.1,
            lon: 5.1,
          }),
          buildObservation({
            time: "2026-06-01T00:00:00+00:00",
            location_id: "loc-b",
            location_name: "auto created for device 05C1A382",
            lat: 43.2,
            lon: 5.2,
          }),
        ],
        devices: [
          buildDevice({
            id: "05C1A382",
            location_id: "loc-b",
          }),
        ],
        locations: [],
      });

      const result = await service.fetchDeviceLocationHistory({
        deviceId: "05C1A382",
        startDate: "2025-10-13",
        endDate: "2026-10-13",
      });

      const obsUrl = requestedUrls(spy).find((u) =>
        u.includes("/observations?")
      );
      expect(obsUrl).toContain("aggregation=daily");
      expect(obsUrl).toContain("device_id=05C1A382");
      expect(obsUrl).toContain("variable=39");
      expect(obsUrl).not.toContain("gapfill");

      expect(result).toHaveLength(2);
      expect(result[0].isCurrent).toBe(true);
      expect(result[0].locationId).toBe("loc-b");
      expect(result[0].label).toBe("Site B");
      expect(result[1].locationId).toBe("loc-a");
      expect(result[1].label).toBe("Site A");
    });

    it("fusionne A→B→A en un site avec plusieurs intervalles", () => {
      const stays = service.buildLocationStaysFromObservations(
        [
          buildObservation({
            time: "2026-01-01T00:00:00+00:00",
            location_id: "loc-a",
            location_name: "auto created for device X",
            lat: 1,
            lon: 1,
          }),
          buildObservation({
            time: "2026-01-02T00:00:00+00:00",
            location_id: "loc-a",
            location_name: "auto created for device X",
            lat: 1,
            lon: 1,
          }),
          buildObservation({
            time: "2026-02-01T00:00:00+00:00",
            location_id: "loc-b",
            location_name: "auto created for device X",
            lat: 2,
            lon: 2,
          }),
          buildObservation({
            time: "2026-03-01T00:00:00+00:00",
            location_id: "loc-a",
            location_name: "auto created for device X",
            lat: 1.1,
            lon: 1.1,
          }),
        ],
        { currentLocationId: "loc-a" }
      );

      expect(stays).toHaveLength(2);
      const siteA = stays.find((s) => s.locationId === "loc-a")!;
      const siteB = stays.find((s) => s.locationId === "loc-b")!;
      expect(siteA.isCurrent).toBe(true);
      expect(siteA.intervals).toHaveLength(2);
      expect(siteA.intervals[0]).toEqual({
        start: "2026-01-01T00:00:00+00:00",
        end: "2026-01-02T00:00:00+00:00",
      });
      expect(siteA.intervals[1]).toEqual({
        start: "2026-03-01T00:00:00+00:00",
        end: "2026-03-01T00:00:00+00:00",
      });
      expect(siteB.intervals).toHaveLength(1);
      expect(stays[0].locationId).toBe("loc-a");
    });

    it("enrichit via le catalogue et garde le nom officiel", () => {
      const catalog = new Map([
        [
          "103",
          buildLocation({
            id: "103",
            name: "Meyreuil Fauvettes",
            influence: "Fond",
            typology: "Périurbaine",
          }),
        ],
      ]);

      const stays = service.buildLocationStaysFromObservations(
        [
          buildObservation({
            time: "2026-01-01T00:00:00+00:00",
            location_id: "loc-auto",
            location_name: "auto created for device X",
            lat: 43.0,
            lon: 5.0,
          }),
          buildObservation({
            time: "2026-06-01T00:00:00+00:00",
            location_id: "103",
            location_name: "Meyreuil Fauvettes",
            lat: 43.47,
            lon: 5.49,
          }),
        ],
        { currentLocationId: "103", catalog }
      );

      expect(stays).toHaveLength(2);
      const named = stays.find((s) => s.locationId === "103")!;
      expect(named.label).toBe("Meyreuil Fauvettes");
      expect(named.fromCatalog).toBe(true);
      expect(named.influence).toBe("Fond");
      expect(named.labelIsFallback).toBe(false);
      const auto = stays.find((s) => s.locationId === "loc-auto")!;
      expect(auto.label).toBe("Site A");
      expect(auto.fromCatalog).toBe(false);
      // « Site A » est un repli : le panneau le remplacera par l'adresse BAN.
      expect(auto.labelIsFallback).toBe(true);
    });

    it("retourne [] s'il n'y a qu'un seul location_id", () => {
      const stays = service.buildLocationStaysFromObservations([
        buildObservation({
          time: "2026-01-01T00:00:00+00:00",
          location_id: "loc-a",
        }),
        buildObservation({
          time: "2026-01-02T00:00:00+00:00",
          location_id: "loc-a",
        }),
      ]);
      expect(stays).toEqual([]);
    });

    it("signale un chevauchement multi-sites mesurés au même timestamp", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      service.buildLocationStaysFromObservations([
        buildObservation({
          time: "2026-08-01T12:00:00+00:00",
          location_id: "loc-a",
          value: 10,
          value_ref: 10,
          value_raw: 9,
        }),
        buildObservation({
          time: "2026-08-01T12:00:00+00:00",
          location_id: "loc-b",
          value: 12,
          value_ref: 12,
          value_raw: 11,
        }),
      ]);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("Chevauchement multi-sites")
      );
      warn.mockRestore();
    });
  });

  describe("fetchTemporalData", () => {
    /** Fenêtre temporelle demandée par une URL d'observations. */
    const chunkWindow = (url: string) => ({
      // `[?&]` évite de capturer le `from_date_time` avec `date_time`.
      from: /from_date_time=([^&]+)/.exec(url)?.[1] ?? "",
      to: /[?&]date_time=([^&]+)/.exec(url)?.[1] ?? "",
    });

    /** Largeur, en jours, de cette fenêtre. */
    const chunkWidthInDays = (url: string): number => {
      const { from, to } = chunkWindow(url);
      return (
        (new Date(to).getTime() - new Date(from).getTime()) /
        (24 * 60 * 60 * 1000)
      );
    };

    it("découpe en tranches de 8 jours maximum en horaire", async () => {
      const spy = mockRoutes(service, { observations: [] });

      await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-04",
        endDate: "2026-09-03",
      });

      const urls = requestedUrls(spy).filter((url) =>
        url.includes("/observations?")
      );
      // Une tranche unique de 30 jours dépasserait le cap de 12 MiB de l'API,
      // qui tronquerait la réponse en retirant la moitié des capteurs — sans que
      // le navigateur puisse le détecter, X-Truncated n'étant pas exposé.
      expect(urls.length).toBeGreaterThan(1);
      urls.forEach((url) => {
        expect(chunkWidthInDays(url)).toBeLessThanOrEqual(8);
        expect(url).toContain("aggregation=hourly");
        expect(url).toContain("limit=500000");
        expect(url).toContain("include=raw_value");
      });
    });

    it("découpe plus fin en quart-horaire — 2 jours maximum par tranche", async () => {
      const spy = mockRoutes(service, { observations: [] });

      await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "quartHeure",
        startDate: "2026-08-28",
        endDate: "2026-09-03",
      });

      const urls = requestedUrls(spy).filter((url) =>
        url.includes("/observations?")
      );
      expect(urls.length).toBeGreaterThan(1);
      urls.forEach((url) => {
        expect(chunkWidthInDays(url)).toBeLessThanOrEqual(2);
        expect(url).toContain("aggregation=quarter-hourly");
      });
    });

    it("découpe sous la journée en scan, l'agrégation la plus volumineuse", async () => {
      const spy = mockRoutes(service, { observations: [] });

      await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "instantane",
        startDate: "2026-09-01",
        endDate: "2026-09-03",
      });

      const urls = requestedUrls(spy).filter((url) =>
        url.includes("/observations?")
      );
      urls.forEach((url) => {
        expect(chunkWidthInDays(url)).toBeLessThanOrEqual(0.25);
        expect(url).toContain("aggregation=scan");
      });
    });

    it("couvre la période demandée sans trou entre les tranches", async () => {
      const spy = mockRoutes(service, { observations: [] });

      await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-04T00:00:00Z",
        endDate: "2026-09-03T00:00:00Z",
      });

      const windows = requestedUrls(spy)
        .filter((url) => url.includes("/observations?"))
        .map(chunkWindow);

      // Chaque tranche reprend exactement là où la précédente s'arrête.
      for (let i = 1; i < windows.length; i++) {
        expect(windows[i].from).toBe(windows[i - 1].to);
      }
      expect(new Date(windows[0].from).toISOString()).toBe(
        "2026-08-04T00:00:00.000Z"
      );
      expect(
        new Date(windows[windows.length - 1].to).toISOString()
      ).toBe("2026-09-03T00:00:00.000Z");
    });

    it("regroupe les observations par horodatage et calcule la moyenne", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            id: "A",
            time: "2026-09-01T10:00:00+00:00",
            value_ref: 10,
          }),
          buildObservation({
            id: "B",
            time: "2026-09-01T10:00:00+00:00",
            value_ref: 20,
          }),
          buildObservation({
            id: "A",
            time: "2026-09-01T11:00:00+00:00",
            value_ref: 30,
          }),
        ],
      });

      const result = await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01T00:00:00Z",
        endDate: "2026-09-01T23:00:00Z",
      });

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        timestamp: "2026-09-01T10:00:00+00:00",
        deviceCount: 2,
        averageValue: 15,
      });
      expect(result[1]).toMatchObject({
        timestamp: "2026-09-01T11:00:00+00:00",
        deviceCount: 1,
        averageValue: 30,
      });
      // Les points sont triés chronologiquement
      expect(
        new Date(result[0].timestamp).getTime()
      ).toBeLessThan(new Date(result[1].timestamp).getTime());
    });

    it("ignore les observations sans valeur exploitable", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({ id: "A", value_ref: 12 }),
          buildObservation({ id: "B", value_ref: null }),
        ],
      });

      const result = await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01T00:00:00Z",
        endDate: "2026-09-01T12:00:00Z",
      });

      expect(result[0].deviceCount).toBe(1);
      expect(result[0].devices[0].id).toBe("A");
    });

    it("filtre sur les capteurs demandés", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({ id: "GARDE" }),
          buildObservation({ id: "IGNORE" }),
        ],
      });

      const result = await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-09-01T00:00:00Z",
        endDate: "2026-09-01T12:00:00Z",
        sites: ["GARDE"],
      });

      expect(result[0].devices.map((device) => device.id)).toEqual(["GARDE"]);
    });

    it("lance les tranches d'observations en parallèle", async () => {
      let inFlight = 0;
      let maxInFlight = 0;
      const releases: Array<() => void> = [];

      vi.spyOn(
        service as unknown as RequestingService,
        "makeRequest"
      ).mockImplementation(() => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        return new Promise((resolve) => {
          releases.push(() => {
            inFlight -= 1;
            resolve([]);
          });
        });
      });

      const pending = service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-04",
        endDate: "2026-09-03",
      });

      await vi.waitFor(() => {
        expect(maxInFlight).toBeGreaterThan(1);
      });

      releases.forEach((release) => release());
      await pending;

      expect(maxInFlight).toBeGreaterThan(1);
    });

    it("poursuit les autres tranches quand l'une échoue, en la journalisant", async () => {
      let call = 0;
      vi.spyOn(service as unknown as RequestingService, "makeRequest").mockImplementation(() => {
        call += 1;
        if (call === 1) {
          return Promise.reject(new Error("HTTP error! status: 504"));
        }
        return Promise.resolve([buildObservation()]);
      });

      const result = await service.fetchTemporalData({
        pollutant: "pm25",
        timeStep: "heure",
        startDate: "2026-08-04",
        endDate: "2026-09-03",
      });

      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining("Échec de la tranche"),
        expect.anything()
      );
      expect(result.length).toBeGreaterThan(0);
    });

    it("retourne un tableau vide pour un polluant non supporté", async () => {
      const spy = mockRoutes(service, {});

      const result = await service.fetchTemporalData({
        pollutant: "h2s",
        timeStep: "heure",
        startDate: "2026-09-01",
        endDate: "2026-09-02",
      });

      expect(result).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe("filtre QAQC (hideAtmoMicroStationQaqc)", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC", "true");
      AtmoMicroService.resetCaches();
    });

    it("exclut les capteurs dont le location_id est une co-location station (code FR dans le nom du site)", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            id: "QAQC_FR",
            location_id: "59",
            location_name: "Nice Magnan FR24035",
            lat: 43.6893,
            lon: 7.2421,
          }),
          buildObservation(),
        ],
        devices: [
          buildDevice({
            id: "QAQC_FR",
            location_id: "59",
            actual_location: "Nice Magnan FR24035",
          }),
          buildDevice(),
        ],
        locations: [
          buildLocation({
            id: "59",
            name: "Nice Magnan FR24035",
            lat: 43.6893,
            lon: 7.2421,
          }),
          buildLocation(),
        ],
        stations: { stations: [] },
      });

      const result = await service.fetchData(baseParams);

      expect(result.map((d) => d.id)).toEqual(["05C1A382"]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("location_id=59")
      );
    });

    it("exclut via location_id résolu par proximité AtmoRef", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            id: "QAQC_NEAR",
            location_id: "29",
            location_name: "Gardanne",
            lat: 43.453584,
            lon: 5.466672,
          }),
          buildObservation(),
        ],
        devices: [
          buildDevice({
            id: "QAQC_NEAR",
            location_id: "29",
            actual_location: "Gardanne",
            lat: 43.453584,
            lon: 5.466672,
          }),
          buildDevice(),
        ],
        locations: [
          buildLocation({
            id: "29",
            name: "Gardanne",
            lat: 43.453584,
            lon: 5.466672,
          }),
          buildLocation(),
        ],
        stations: {
          stations: [
            {
              id_station: "FR03030",
              nom_station: "Gardanne",
              latitude: 43.453584,
              longitude: 5.466672,
              id_site: "29",
            },
          ],
        },
      });

      const result = await service.fetchData(baseParams);

      expect(result.map((d) => d.id)).toEqual(["05C1A382"]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("location_id=29")
      );
    });

    it("exclut via location_id issu de id_site AtmoRef (jointure officielle)", async () => {
      mockRoutes(service, {
        observations: [
          buildObservation({
            id: "QAQC_ID_SITE",
            location_id: "11",
            location_name: "Avignon Mairie",
            lat: 43.949673,
            lon: 4.804341,
          }),
          buildObservation(),
        ],
        devices: [
          buildDevice({
            id: "QAQC_ID_SITE",
            location_id: "11",
            actual_location: "Avignon Mairie",
            lat: 43.949673,
            lon: 4.804341,
          }),
          buildDevice(),
        ],
        locations: [
          buildLocation({
            id: "11",
            name: "Avignon Mairie",
            lat: 43.949673,
            lon: 4.804341,
          }),
          buildLocation(),
        ],
        stations: {
          stations: [
            {
              id_station: "FR03080",
              nom_station: "Avignon Mairie",
              latitude: 43.949673,
              longitude: 4.804341,
              id_site: 11,
            },
          ],
        },
      });

      const result = await service.fetchData(baseParams);

      expect(result.map((d) => d.id)).toEqual(["05C1A382"]);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("location_id=11")
      );
    });

    it("conserve les capteurs co-localisés quand le flag est désactivé", async () => {
      vi.stubEnv("NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC", "false");
      AtmoMicroService.resetCaches();

      mockRoutes(service, {
        observations: [
          buildObservation({
            id: "QAQC_FR",
            location_id: "59",
            location_name: "Nice Magnan FR24035",
            lat: 43.6893,
            lon: 7.2421,
          }),
        ],
        devices: [
          buildDevice({
            id: "QAQC_FR",
            location_id: "59",
            actual_location: "Nice Magnan FR24035",
          }),
        ],
        locations: [
          buildLocation({
            id: "59",
            name: "Nice Magnan FR24035",
            lat: 43.6893,
            lon: 7.2421,
          }),
        ],
      });

      const result = await service.fetchData(baseParams);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("QAQC_FR");
    });
  });
});
