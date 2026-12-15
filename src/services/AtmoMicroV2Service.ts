import { BaseDataService } from "./BaseDataService";
import {
  AtmoMicroLikeService,
  DeviceLocationInterval,
  DeviceLocationStay,
  HistoricalDataPoint,
  MeasurementDevice,
  MicrospotDevice,
  MicrospotLocation,
  MicrospotObservation,
  StationVariable,
  TemporalDataPoint,
} from "../types";
import { getAirQualityLevel } from "../utils";
import { pollutants } from "../constants/pollutants";
import { featureFlags } from "../config/featureFlags";
import {
  getCachedQaqcLocationIdSet,
  getCachedQaqcRefStations,
  resetQaqcStationsCache,
} from "../utils/atmoMicroStationQaqc";
import { getMicrospotApiBaseUrl } from "../auth/keycloakConfig";
import { getAccessToken } from "../auth/tokenStore";
import { isInLiveSlot } from "../utils/mapInstant";

/**
 * Service microcapteurs AtmoSud adossé à la nouvelle API « microspot ».
 *
 * Remplace AtmoMicroService (api.atmosud.org/observations/capteurs), qui passait
 * par une base intermédiaire. Deux différences de fond, pas un simple renommage :
 *
 * 1. Le modèle est le CAPTEUR, pas le site. Un marqueur = un capteur (`device.id`).
 *    Les sites de co-location de calibration peuvent porter plusieurs marqueurs ;
 *    la diffusion carte publique les masque via `hideAtmoMicroStationQaqc`.
 * 2. Les identifiants n'ont aucune correspondance avec les anciens `id_site`,
 *    qui n'étaient qu'un auto-incrément de la base intermédiaire. Aucune
 *    jointure entre les deux APIs n'est possible.
 *
 * Voir docs/ATMOMICRO_DONNEES_ET_METADONNEES.md pour le contrat de données.
 */

/** Codes ISO des variables attendus par l'API, par code polluant interne. */
export const VARIABLE_ISO_CODES: Record<string, string> = {
  pm25: "39",
  pm10: "24",
  pm1: "68",
  no2: "03",
  o3: "08",
  so2: "01",
};

/** Code polluant interne, par code ISO de variable. Inverse de VARIABLE_ISO_CODES. */
const POLLUTANT_BY_ISO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(VARIABLE_ISO_CODES).map(([pollutant, iso]) => [
    iso,
    pollutant,
  ])
);

interface TimeStepConfig {
  /** Libellé d'agrégation attendu par l'API (anglais). */
  aggregation: "scan" | "quarter-hourly" | "hourly" | "daily";
  /**
   * Fenêtre de fraîcheur en minutes, pour /observations/latest.
   * Ignorée en `daily` : voir getDailyLatestDelayMinutes.
   */
  delay: number;
}

/**
 * Pas de temps de l'application vers l'agrégation de l'API.
 */
const TIME_STEP_CONFIGS: Record<string, TimeStepConfig> = {
  instantane: { aggregation: "scan", delay: 181 },
  deuxMin: { aggregation: "scan", delay: 3 },
  quartHeure: { aggregation: "quarter-hourly", delay: 19 },
  heure: { aggregation: "hourly", delay: 64 },
  jour: { aggregation: "daily", delay: 2880 },
};

/**
 * Fenêtre de fraîcheur, en minutes, pour la moyenne journalière de la veille.
 *
 * L'API horodate une moyenne journalière au début du jour UTC (J-1 → J-1T00:00Z).
 * Son âge varie donc de 24 h à 48 h au fil de la journée : aucune constante ne
 * convient. Trop courte, la carte se vide en fin de journée ; trop longue, J-2
 * entre dans la fenêtre juste après minuit UTC et s'affiche comme la veille pour
 * les capteurs dont J-1 manque (ou n'est pas encore publiée).
 *
 * On calcule donc la fenêtre pour qu'elle s'arrête pile à J-1 00:00 UTC
 * (+1 min pour inclure la borne) : J-1 toujours incluse, J-2 jamais.
 */
export const getDailyLatestDelayMinutes = (now: Date = new Date()): number => {
  const startOfYesterdayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - 1
  );
  return Math.ceil((now.getTime() - startOfYesterdayUtc) / 60000) + 1;
};

/** Plafond dur de l'API. Toujours le demander : le défaut est 500 et tronque en silence. */
const MAX_LIMIT = 500000;

/**
 * Taille de tranche temporelle, en jours, par agrégation.
 *
 * Ce n'est pas `limit` qui dimensionne ces tranches — son plafond de 500 000 est
 * bien au-delà de ce qu'une tranche produit. La contrainte est la **taille de
 * réponse** : l'API plafonne `/observations` à 12 MiB et tronque au-delà.
 *
 * Cette troncature est particulièrement traître pour un client web. Elle enlève
 * des **capteurs**, pas du temps : sur une fenêtre de 30 jours en horaire, la
 * réponse revient avec 62 capteurs au lieu de 125, sur toute la plage demandée.
 * Le JSON est valide, la carte et le graphique se dessinent — simplement avec la
 * moitié du parc en moins. Et l'en-tête `X-Truncated` qui la signale n'est pas
 * exposé par CORS, donc illisible depuis le navigateur : rien ne permet de la
 * détecter côté client. La seule parade est de rester franchement sous le cap.
 *
 * D'où ces valeurs, mesurées le 2026-09-04 (PM2.5, tout le parc, `limit=500000`),
 * qui visent ~60 % du plafond :
 *   scan 0,25 j          -> 22 218 lignes, 7,2 Mo (59 %), 21 s
 *   quarter-hourly 2 j   -> 23 344 lignes, 7,6 Mo (63 %), 22 s
 *   hourly 8 j           -> 22 722 lignes, 7,3 Mo (61 %), 21 s
 *   daily 180 j          -> ~14 000 lignes, ~4,6 Mo (~38 %)
 *
 * Les valeurs précédentes (scan 0,5 j, quart-horaire 3 j, horaire 12 j, daily
 * 365 j) tenaient entre 90 et 100 % du cap : `scan` était déjà tronqué, et les
 * autres l'auraient été à la première croissance du parc. Elles étaient aussi
 * deux fois plus lentes par requête (34 à 41 s contre 21 s).
 */
const CHUNK_DAYS_BY_AGGREGATION: Record<TimeStepConfig["aggregation"], number> =
  {
    scan: 0.25,
    "quarter-hourly": 2,
    hourly: 8,
    daily: 180,
  };

/** Préfixe du placeholder interne que l'API laisse fuiter dans `location_name`. */
const AUTO_CREATED_LOCATION_PREFIX = "auto created for device";

const CACHE_DURATION_MS = 30 * 60 * 1000; // 30 min : les métadonnées changent rarement

export class AtmoMicroV2Service
  extends BaseDataService
  implements AtmoMicroLikeService
{
  private readonly BASE_URL = getMicrospotApiBaseUrl();

  private lastMeasuresUnavailable = false;

  /** Auth Keycloak / params privilégiés : uniquement l'API microspot. */
  private isMicrospotUrl(url: string): boolean {
    if (url.startsWith(this.BASE_URL)) {
      return true;
    }
    // BASE relative `/microspot` vs URL absolue same-origin
    try {
      const parsed = new URL(
        url,
        typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
      );
      return parsed.pathname === '/microspot' || parsed.pathname.startsWith('/microspot/');
    } catch {
      return false;
    }
  }

  /**
   * Injecte le Bearer Keycloak + params privilégiés sur les appels microspot.
   * Les autres URLs (ex. AtmoRef pour le QAQC) restent intactes — pas d'auth.
   * Si l'API refuse le Bearer (401), repli sur l'appel public.
   *
   * @see uspot-api-export docs/auth-keycloak-front.md
   */
  protected async makeRequest(
    url: string,
    options?: RequestInit
  ): Promise<unknown> {
    const token = getAccessToken();
    if (!token || !this.isMicrospotUrl(url)) {
      return super.makeRequest(url, options);
    }

    const enrichedUrl = this.withPrivilegedParams(url);
    // Plain object : BaseDataService fusionne via spread (Headers ne s'étale pas).
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (options?.headers) {
      new Headers(options.headers).forEach((value, key) => {
        headers[key] = value;
      });
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      return await super.makeRequest(enrichedUrl, { ...options, headers });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Bearer absent côté API / expiré / azp refusé → ne pas casser la carte.
      if (/\bstatus: 401\b/.test(message)) {
        console.warn(
          '[AtmoMicro] appel privilégié refusé (401), repli public:',
          enrichedUrl
        );
        return super.makeRequest(url, options);
      }
      throw error;
    }
  }

  /** `invalid` / `include_non_exposed` selon la route microspot. */
  private withPrivilegedParams(url: string): string {
    const base =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const parsed = new URL(url, base);
    const path = parsed.pathname;

    if (path.includes('/observations')) {
      parsed.searchParams.set('invalid', 'true');
      parsed.searchParams.set('include_non_exposed', 'true');
    } else if (path.includes('/lists/')) {
      parsed.searchParams.set('include_non_exposed', 'true');
    }

    // Conserver une URL relative si l'appel l'était (proxy `/microspot`).
    if (url.startsWith('/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return parsed.toString();
  }

  // Caches STATIQUES partagés entre instances, pour éviter les requêtes
  // redondantes : plusieurs composants instancient le service.
  private static devicesCache: MicrospotDevice[] | null = null;
  private static devicesFetchedAt = 0;
  private static devicesFetchPromise: Promise<MicrospotDevice[]> | null = null;

  private static locationsCache: Map<string, MicrospotLocation> | null = null;
  private static locationsFetchedAt = 0;
  private static locationsFetchPromise: Promise<
    Map<string, MicrospotLocation>
  > | null = null;

  constructor() {
    super("atmoMicro");
  }

  /**
   * Vide les caches statiques. Destiné aux tests, qui n'ont ainsi plus besoin
   * de percer les champs privés via `as any`.
   */
  static resetCaches(): void {
    AtmoMicroV2Service.devicesCache = null;
    AtmoMicroV2Service.devicesFetchedAt = 0;
    AtmoMicroV2Service.devicesFetchPromise = null;
    AtmoMicroV2Service.locationsCache = null;
    AtmoMicroV2Service.locationsFetchedAt = 0;
    AtmoMicroV2Service.locationsFetchPromise = null;
    resetQaqcStationsCache();
  }

  /**
   * Set des `location_id` microspot en co-location station (QAQC), ou vide
   * si le flag est off. Construit une fois depuis /lists/locations × AtmoRef.
   */
  private async getQaqcLocationIdsIfEnabled(
    locations?: Map<string, MicrospotLocation>
  ): Promise<Set<string>> {
    if (!featureFlags.hideAtmoMicroStationQaqc) {
      return new Set();
    }
    const locs =
      locations ??
      (await this.getCachedLocations().catch(() => {
        console.warn(
          "[AtmoMicro] lists/locations indisponible pour le filtre QAQC"
        );
        return new Map<string, MicrospotLocation>();
      }));
    const stations = await getCachedQaqcRefStations((url) =>
      this.makeRequest(url)
    );
    return getCachedQaqcLocationIdSet(locs, stations);
  }

  /**
   * Expose l'état incident pour permettre à l'UI d'afficher un bandeau.
   *
   * Contrairement à l'ancien service, un résultat vide (204) n'est PAS un
   * incident : c'est une réponse valide signifiant « aucune donnée ne correspond
   * aux filtres ». Seule une panne réelle (réseau, HTTP >= 400) lève le drapeau.
   */
  isMeasuresUnavailableIncident(): boolean {
    return this.lastMeasuresUnavailable;
  }

  // ---------------------------------------------------------------------------
  // Correspondances
  // ---------------------------------------------------------------------------

  private getVariableIsoCode(pollutant: string): string | null {
    return VARIABLE_ISO_CODES[pollutant] ?? null;
  }

  private getTimeStepConfig(timeStep: string): TimeStepConfig | null {
    return TIME_STEP_CONFIGS[timeStep] ?? null;
  }

  /**
   * Nom affichable d'un capteur.
   *
   * Ni `name` ni `location_name` ne suffit seul : sur les capteurs sans site
   * nommé, `location_name` vaut "auto created for device <id>" (placeholder
   * interne de l'API) alors que `name` est propre ; sur les capteurs installés
   * sur un site nommé, c'est l'inverse et `name` est null.
   */
  private buildDisplayName(source: {
    id: string;
    name?: string | null;
    locationName?: string | null;
  }): string {
    const { id, name, locationName } = source;

    if (locationName && !locationName.startsWith(AUTO_CREATED_LOCATION_PREFIX)) {
      return locationName;
    }

    return name || locationName || id;
  }

  /** Compose le champ `address` attendu par l'UI : "<nom>, <influence>" si connue. */
  private buildAddress(
    displayName: string,
    locationId: string | null | undefined,
    locations: Map<string, MicrospotLocation>
  ): string {
    const influence = locationId
      ? locations.get(locationId)?.influence
      : undefined;

    return influence ? `${displayName}, ${influence}` : displayName;
  }

  private isValidCoordinate(
    lat: number | null | undefined,
    lon: number | null | undefined
  ): boolean {
    return (
      typeof lat === "number" &&
      typeof lon === "number" &&
      !isNaN(lat) &&
      !isNaN(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180
    );
  }

  // ---------------------------------------------------------------------------
  // Journalisation des capteurs écartés
  //
  // Conservée à l'identique de l'ancien service : le runbook
  // docs/flow-atmomicro-marqueurs.md s'appuie sur ces préfixes de log.
  // ---------------------------------------------------------------------------

  private logExcludedDevices(
    excluded: Array<{ id: string; name: string; reason: string }>,
    context: { pollutant: string; variableIsoCode: string }
  ): void {
    // Diagnostic seulement : NEXT_PUBLIC_HISTORICAL_MODE_LOGS=true (au build).
    if (!featureFlags.historicalModeLogs || excluded.length === 0) return;

    console.groupCollapsed(
      `[AtmoMicro][DEBUG] ${excluded.length} capteur(s) exclus de l'affichage (source lists/devices) - polluant=${context.pollutant}, variable=${context.variableIsoCode}`
    );
    excluded.forEach((device) => {
      console.log(
        `[AtmoMicro][EXCLUDED] id=${device.id} | nom="${device.name}" | raison=${device.reason}`
      );
    });
    console.groupEnd();
  }

  private logPostFilterExcludedDevices(
    excluded: Array<{ id: string; name: string; reason: string }>,
    context: { pollutant: string; variableIsoCode: string }
  ): void {
    // Diagnostic seulement : NEXT_PUBLIC_HISTORICAL_MODE_LOGS=true (au build).
    if (!featureFlags.historicalModeLogs || excluded.length === 0) return;

    console.groupCollapsed(
      `[AtmoMicro][DEBUG] ${excluded.length} capteur(s) exclus apres filtrage (non affiches sur carte) - polluant=${context.pollutant}, variable=${context.variableIsoCode}`
    );
    excluded.forEach((device) => {
      console.log(
        `[AtmoMicro][POST_FILTER_EXCLUDED] id=${device.id} | nom="${device.name}" | raison=${device.reason}`
      );
    });
    console.groupEnd();
  }

  // ---------------------------------------------------------------------------
  // Caches de référentiels
  // ---------------------------------------------------------------------------

  /** Parc de capteurs, avec leurs variables, marque/modèle et localisation courante. */
  private async getCachedDevices(): Promise<MicrospotDevice[]> {
    const now = Date.now();
    const cacheValid =
      AtmoMicroV2Service.devicesCache &&
      now - AtmoMicroV2Service.devicesFetchedAt < CACHE_DURATION_MS;

    if (cacheValid && AtmoMicroV2Service.devicesCache) {
      return AtmoMicroV2Service.devicesCache;
    }

    // Verrou : si un fetch est déjà en cours, attendre sa complétion plutôt que
    // d'en lancer un second.
    if (AtmoMicroV2Service.devicesFetchPromise) {
      return await AtmoMicroV2Service.devicesFetchPromise;
    }

    AtmoMicroV2Service.devicesFetchPromise = (async () => {
      try {
        const url = `${this.BASE_URL}/lists/devices`;
        const response = await this.makeRequest(url);
        // Réponse inattendue (page HTML, 204, objet d'erreur) : on lève pour ne
        // pas mettre en cache une liste vide pendant CACHE_DURATION_MS.
        if (!Array.isArray(response)) {
          throw new Error("lists/devices : réponse inattendue (tableau attendu)");
        }
        const devices: MicrospotDevice[] = response;

        AtmoMicroV2Service.devicesCache = devices;
        AtmoMicroV2Service.devicesFetchedAt = Date.now();
        return devices;
      } finally {
        AtmoMicroV2Service.devicesFetchPromise = null;
      }
    })();

    return await AtmoMicroV2Service.devicesFetchPromise;
  }

  /**
   * Sites de mesure, indexés par identifiant.
   *
   * Sert uniquement à retrouver `influence` (et `typology`), absents des
   * observations. La route ne couvre qu'une partie des `location_id` référencés
   * par /lists/devices — c'est une limite de l'API, l'absence est donc un cas
   * normal et non une erreur.
   */
  private async getCachedLocations(): Promise<Map<string, MicrospotLocation>> {
    const now = Date.now();
    const cacheValid =
      AtmoMicroV2Service.locationsCache &&
      now - AtmoMicroV2Service.locationsFetchedAt < CACHE_DURATION_MS;

    if (cacheValid && AtmoMicroV2Service.locationsCache) {
      return AtmoMicroV2Service.locationsCache;
    }

    if (AtmoMicroV2Service.locationsFetchPromise) {
      return await AtmoMicroV2Service.locationsFetchPromise;
    }

    AtmoMicroV2Service.locationsFetchPromise = (async () => {
      try {
        const url = `${this.BASE_URL}/lists/locations`;
        const response = await this.makeRequest(url);
        if (!Array.isArray(response)) {
          throw new Error("lists/locations : réponse inattendue (tableau attendu)");
        }
        const locations: MicrospotLocation[] = response;

        const byId = new Map<string, MicrospotLocation>(
          locations.map((location) => [location.id, location])
        );

        AtmoMicroV2Service.locationsCache = byId;
        AtmoMicroV2Service.locationsFetchedAt = Date.now();
        return byId;
      } finally {
        AtmoMicroV2Service.locationsFetchPromise = null;
      }
    })();

    return await AtmoMicroV2Service.locationsFetchPromise;
  }

  // ---------------------------------------------------------------------------
  // Marqueurs de la carte
  // ---------------------------------------------------------------------------

  async fetchData(params: {
    pollutant: string;
    timeStep: string;
    sources: string[];
    signalAirPeriod?: { startDate: string; endDate: string };
    mobileAirPeriod?: { startDate: string; endDate: string };
    selectedSensors?: string[];
    signalAirSelectedTypes?: string[];
  }): Promise<MeasurementDevice[]> {
    // Avant les sorties anticipées (polluant ou pas de temps non supporté) :
    // sans requête, pas d'incident hérité du chargement précédent.
    this.lastMeasuresUnavailable = false;
    try {
      const variableIsoCode = this.getVariableIsoCode(params.pollutant);
      if (!variableIsoCode) {
        console.warn(`Polluant ${params.pollutant} non supporté par AtmoMicro`);
        return [];
      }

      const timeStepConfig = this.getTimeStepConfig(params.timeStep);
      if (!timeStepConfig) {
        console.warn(
          `Pas de temps ${params.timeStep} non supporté par AtmoMicro`
        );
        return [];
      }

      // Trois appels en parallèle. Contrairement à l'ancien service, les
      // observations portent déjà les métadonnées utiles (marque, modèle) :
      // /lists/devices ne sert plus qu'aux capteurs sans mesure récente, et
      // /lists/locations qu'à retrouver `influence` (+ filtre QAQC).
      const [observations, devices, locations] = await Promise.all([
        this.fetchLatestObservations(
          variableIsoCode,
          timeStepConfig.aggregation,
          timeStepConfig.aggregation === "daily"
            ? getDailyLatestDelayMinutes()
            : timeStepConfig.delay
        ).catch((error: unknown) => {
          // Panne réelle : on garde les capteurs grisés issus de /lists/devices.
          this.lastMeasuresUnavailable = true;
          console.warn(
            "[AtmoMicro] observations/latest indisponible, fallback capteurs uniquement:",
            error
          );
          return [] as MicrospotObservation[];
        }),
        this.getCachedDevices().catch((error: unknown) => {
          console.warn("[AtmoMicro] lists/devices indisponible:", error);
          return [] as MicrospotDevice[];
        }),
        this.getCachedLocations().catch((error: unknown) => {
          // `influence` est un enrichissement : son absence ne doit pas priver
          // la carte de ses marqueurs.
          console.warn("[AtmoMicro] lists/locations indisponible:", error);
          return new Map<string, MicrospotLocation>();
        }),
      ]);

      // Après locations : croiser avec AtmoRef pour obtenir les location_id QAQC.
      const qaqcLocationIds = await this.getQaqcLocationIdsIfEnabled(locations);

      const { eligibleDevices, excludedDevices } = this.filterDevicesByVariable(
        devices,
        variableIsoCode
      );

      this.logExcludedDevices(excludedDevices, {
        pollutant: params.pollutant,
        variableIsoCode,
      });

      const pollutantConfig = pollutants[params.pollutant];
      if (!pollutantConfig) {
        console.warn(`Polluant ${params.pollutant} non configuré`);
        return [];
      }

      const measurementDevices: MeasurementDevice[] = [];
      const postFilterExcluded: Array<{
        id: string;
        name: string;
        reason: string;
      }> = [];
      const seenDeviceIds = new Set<string>();
      // Une même horloge pour toutes les observations de la réponse.
      const now = new Date();

      // 1. Les capteurs ayant une mesure récente : coordonnées et métadonnées
      //    proviennent de l'observation, donc à jour.
      for (const observation of observations) {
        const displayName = this.buildDisplayName({
          id: observation.id,
          name: observation.name,
          locationName: observation.location_name,
        });

        if (!this.isValidCoordinate(observation.lat, observation.lon)) {
          postFilterExcluded.push({
            id: observation.id,
            name: displayName,
            reason: `coordonnees invalides dans observations/latest (lat=${observation.lat}, lon=${observation.lon})`,
          });
          // Marqué comme vu pour qu'il ne réapparaisse pas en marqueur gris à
          // l'étape 2 : le capteur mesure bel et bien, l'afficher « inactif »
          // affirmerait le contraire. Sans position exploitable, on l'écarte.
          seenDeviceIds.add(observation.id);
          continue;
        }

        if (qaqcLocationIds.size > 0 && observation.location_id) {
          if (qaqcLocationIds.has(String(observation.location_id))) {
            postFilterExcluded.push({
              id: observation.id,
              name: displayName,
              reason: `colocation station ref QAQC (location_id=${observation.location_id})`,
            });
            seenDeviceIds.add(observation.id);
            continue;
          }
        }

        // `value_ref` est la meilleure valeur disponible (corrigée sinon brute)
        // et n'est jamais nulle quand une mesure existe : plus besoin de la
        // cascade ni du cas particulier quart-horaire de l'ancien service.
        // Nulle, il n'y a pas de mesure (pas de temps « R » reconstruit, toujours
        // vide) : le capteur n'est pas marqué vu et passe à l'étape 2, en gris,
        // au lieu d'afficher un faux 0 « actif ».
        if (observation.value_ref === null || observation.value_ref === undefined) {
          continue;
        }
        // Même traitement pour une mesure d'un autre créneau que celui de la
        // TimeBar : `delay` laisse passer le créneau précédent tant que le
        // suivant n'est pas publié, et la fenêtre journalière s'arrête au
        // jour UTC, en retard d'un jour entre minuit à Paris et minuit UTC.
        if (!isInLiveSlot(observation.time, params.timeStep, now)) {
          continue;
        }
        const displayValue = observation.value_ref;

        // Détection de correction : `value_raw` est renseigné sur 100 % des
        // lignes dès lors qu'on demande include=raw_value, donc `value` non nul
        // suffit. C'est ce qui élimine le faux positif de l'ancien service,
        // où `valeur_brute` absent rendait la comparaison toujours vraie.
        const hasCorrection = observation.value !== null;

        measurementDevices.push({
          id: observation.id,
          name: displayName,
          latitude: observation.lat,
          longitude: observation.lon,
          source: this.sourceCode,
          pollutant: params.pollutant,
          value: displayValue,
          unit: observation.unit,
          timestamp: observation.time,
          status: "active",
          qualityLevel: getAirQualityLevel(
            displayValue,
            pollutantConfig.thresholds
          ),
          address: this.buildAddress(
            displayName,
            observation.location_id,
            locations
          ),
          // `code_station_commun` n'a pas d'équivalent dans microspot : le champ
          // a été abandonné pour cette source.
          departmentId: "",
          corrected_value: hasCorrection ? observation.value ?? undefined : undefined,
          raw_value: observation.value_raw ?? undefined,
          has_correction: hasCorrection,
        });

        seenDeviceIds.add(observation.id);
      }

      // 2. Les capteurs sans mesure récente, en gris. Coordonnées issues de
      //    /lists/devices, donc potentiellement moins fraîches.
      for (const device of eligibleDevices) {
        if (seenDeviceIds.has(device.id)) continue;

        const displayName = this.buildDisplayName({
          id: device.id,
          name: device.name,
          locationName: device.actual_location,
        });

        // Un capteur sans site n'est pas plaçable sur une carte. C'est un cas
        // attendu, et voulu côté API : un capteur passé sur une campagne non
        // diffusable reste listé ici, mais sans localisation, puisque sa position
        // courante appartient à cette campagne. Sa donnée reste accessible sur
        // /observations pour la période où il était sur une campagne diffusable —
        // le mode temporel la reprendra donc naturellement, les observations
        // portant alors leurs propres coordonnées.
        if (!device.location_id) {
          postFilterExcluded.push({
            id: device.id,
            name: displayName,
            reason:
              "capteur sans location_id (campagne courante non diffusable) — non placable en temps reel",
          });
          continue;
        }

        if (!this.isValidCoordinate(device.lat, device.lon)) {
          postFilterExcluded.push({
            id: device.id,
            name: displayName,
            reason: `coordonnees invalides dans lists/devices (lat=${device.lat}, lon=${device.lon})`,
          });
          continue;
        }

        if (qaqcLocationIds.size > 0 && device.location_id) {
          if (qaqcLocationIds.has(String(device.location_id))) {
            postFilterExcluded.push({
              id: device.id,
              name: displayName,
              reason: `colocation station ref QAQC (location_id=${device.location_id})`,
            });
            continue;
          }
        }

        measurementDevices.push({
          id: device.id,
          name: displayName,
          latitude: device.lat as number,
          longitude: device.lon as number,
          source: this.sourceCode,
          pollutant: params.pollutant,
          value: 0,
          unit: "µg/m³",
          timestamp: new Date().toISOString(),
          status: "inactive",
          qualityLevel: "default",
          address: this.buildAddress(
            displayName,
            device.location_id,
            locations
          ),
          departmentId: "",
        });
      }

      this.logPostFilterExcludedDevices(postFilterExcluded, {
        pollutant: params.pollutant,
        variableIsoCode,
      });

      return measurementDevices;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des données AtmoMicro:",
        error
      );
      throw error;
    }
  }

  /**
   * Ne garde que les capteurs mesurant la variable demandée.
   *
   * `variables` est un tableau d'objets côté microspot, là où l'ancienne API
   * exposait une chaîne séparée par des virgules.
   */
  private filterDevicesByVariable(
    devices: MicrospotDevice[],
    variableIsoCode: string
  ): {
    eligibleDevices: MicrospotDevice[];
    excludedDevices: Array<{ id: string; name: string; reason: string }>;
  } {
    const eligibleDevices: MicrospotDevice[] = [];
    const excludedDevices: Array<{
      id: string;
      name: string;
      reason: string;
    }> = [];

    for (const device of devices) {
      const displayName = this.buildDisplayName({
        id: device.id,
        name: device.name,
        locationName: device.actual_location,
      });

      if (!Array.isArray(device.variables) || device.variables.length === 0) {
        excludedDevices.push({
          id: device.id,
          name: displayName,
          reason: "variables absentes ou vides dans lists/devices",
        });
        continue;
      }

      const measuresVariable = device.variables.some(
        (variable) => variable.variable_iso_code === variableIsoCode
      );

      if (!measuresVariable) {
        const declared = device.variables
          .map((variable) => variable.variable_iso_code)
          .join(", ");
        excludedDevices.push({
          id: device.id,
          name: displayName,
          reason: `variable demandee absente (${variableIsoCode}) ; variables capteur=[${declared}]`,
        });
        continue;
      }

      eligibleDevices.push(device);
    }

    return { eligibleDevices, excludedDevices };
  }

  /**
   * Dernière mesure de chaque capteur pour une variable.
   *
   * Un 204 (aucune donnée) remonte un tableau vide, pas une erreur : c'est une
   * réponse valide de l'API.
   */
  private async fetchLatestObservations(
    variableIsoCode: string,
    aggregation: string,
    delay: number
  ): Promise<MicrospotObservation[]> {
    const url =
      `${this.BASE_URL}/observations/latest` +
      `?aggregation=${aggregation}` +
      `&variable=${variableIsoCode}` +
      `&delay=${delay}` +
      // 1 décimale : le rendu carte arrondit ensuite à l'entier dans createCustomIcon,
      // mais une troncature entière côté API fausserait les seuils de qualité.
      `&decimals=1` +
      `&include=raw_value,device_model` +
      `&limit=${MAX_LIMIT}`;

    const response = await this.makeRequest(url);

    // 204 ou corps vide : BaseDataService renvoie null.
    if (response === null) {
      return [];
    }

    if (!Array.isArray(response)) {
      throw new Error("Format de réponse inattendu pour observations/latest");
    }

    this.warnIfTruncated(response.length, MAX_LIMIT, "observations/latest");

    return response;
  }

  /**
   * Avertit quand une réponse a probablement été tronquée par `limit`.
   *
   * L'API signale la troncature par les en-têtes X-Truncated / X-Result-Count,
   * mais elle ne les expose pas via Access-Control-Expose-Headers : ils sont
   * illisibles depuis le navigateur. On se rabat donc sur le nombre de lignes,
   * ce qui est fiable puisque c'est ce service qui fixe `limit`.
   *
   * Depuis le passage du plafond à 500 000, ce garde-fou ne devrait plus jamais
   * se déclencher aux tailles de tranche retenues : s'il parle, c'est que la
   * volumétrie a explosé et que le découpage est à revoir.
   *
   * Attention, il ne couvre PAS l'autre mode de troncature, celui du cap de
   * 12 MiB : la réponse est alors du JSON valide amputé de la moitié des
   * capteurs, avec un nombre de lignes très inférieur à `limit`. Aucun signal
   * exploitable côté navigateur tant que l'API n'expose pas `X-Truncated` via
   * `Access-Control-Expose-Headers` — d'où le dimensionnement prudent de
   * CHUNK_DAYS_BY_AGGREGATION, seule protection disponible.
   */
  private warnIfTruncated(
    rowCount: number,
    limit: number,
    context: string
  ): boolean {
    if (rowCount < limit) return false;

    console.warn(
      `[AtmoMicro] ${context}: ${rowCount} lignes reçues pour une limite de ${limit} — ` +
        `réponse probablement tronquée, des données manquent. ` +
        `Resserrer les filtres ou réduire la fenêtre temporelle.`
    );
    return true;
  }

  // ---------------------------------------------------------------------------
  // Métadonnées d'un capteur
  // ---------------------------------------------------------------------------

  /**
   * Variables mesurées et modèle d'un capteur. Lit le cache, sans appel réseau
   * supplémentaire — comme l'ancien service.
   *
   * Note : microspot n'expose que les 6 polluants diffusés. Les variables
   * annexes de l'ancienne API (Air Temp., Air Hum., Air Pres., CO, CO2, H2S,
   * NO, NOx, PM4, *_Nombre, Batterie) disparaissent, mais le mapping les
   * ignorait déjà.
   */
  async fetchSiteVariables(siteId: string): Promise<{
    variables: Record<string, StationVariable>;
    sensorModel?: string;
  }> {
    try {
      const devices = await this.getCachedDevices();
      const device = devices.find((candidate) => candidate.id === siteId);

      if (!device) {
        console.warn(`Capteur ${siteId} non trouvé dans le cache`);
        return { variables: {} };
      }

      const variables: Record<string, StationVariable> = {};

      for (const variable of device.variables ?? []) {
        const pollutantCode = POLLUTANT_BY_ISO_CODE[variable.variable_iso_code];
        if (pollutantCode && pollutants[pollutantCode]) {
          variables[pollutantCode] = {
            label: pollutants[pollutantCode].name,
            code_iso: variable.variable_iso_code,
            // /lists/devices ne liste que les variables effectivement mesurées :
            // une variable présente est en service.
            en_service: true,
          };
        }
      }

      return {
        variables,
        sensorModel: device.model || undefined,
      };
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des variables du capteur:",
        error
      );
      throw error;
    }
  }

  /**
   * Cadence de mesure du capteur, en secondes.
   *
   * Lue sur `include=metadata` des observations (cadence CAPTEUR, renseignée
   * partout) et non sur le `scan_interval` de /lists/devices (cadence par
   * variable, renseignée sur une poignée de couples seulement).
   */
  async fetchSensorTimeStep(
    siteId: string,
    pollutant: string
  ): Promise<number | null> {
    try {
      const variableIsoCode = this.getVariableIsoCode(pollutant);
      if (!variableIsoCode) {
        console.warn(`Polluant ${pollutant} non supporté par AtmoMicro`);
        return null;
      }

      const url =
        `${this.BASE_URL}/observations/latest` +
        `?aggregation=scan` +
        `&device_id=${encodeURIComponent(siteId)}` +
        `&variable=${variableIsoCode}` +
        `&decimals=0` +
        `&include=metadata` +
        `&limit=1`;

      const response = await this.makeRequest(url);

      if (!response || !Array.isArray(response) || response.length === 0) {
        console.warn(`Aucune mesure trouvée pour le capteur ${siteId}`);
        return null;
      }

      const scanInterval = (response[0] as MicrospotObservation).scan_interval;
      return typeof scanInterval === "number" ? scanInterval : null;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération du pas de temps du capteur:",
        error
      );
      return null;
    }
  }

  /** Coordonnées à jour d'un capteur, avec repli sur le référentiel. */
  async fetchSiteCoordinates(
    siteId: string
  ): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const url =
        `${this.BASE_URL}/observations/latest` +
        `?aggregation=scan` +
        `&device_id=${encodeURIComponent(siteId)}` +
        `&decimals=0` +
        `&limit=1`;

      const response = await this.makeRequest(url);

      if (Array.isArray(response) && response.length > 0) {
        const observation = response[0] as MicrospotObservation;
        if (this.isValidCoordinate(observation.lat, observation.lon)) {
          return { latitude: observation.lat, longitude: observation.lon };
        }
      }

      // Pas de mesure récente : se rabattre sur la position du référentiel.
      const devices = await this.getCachedDevices();
      const device = devices.find((candidate) => candidate.id === siteId);

      if (device && this.isValidCoordinate(device.lat, device.lon)) {
        return {
          latitude: device.lat as number,
          longitude: device.lon as number,
        };
      }

      console.warn(`Capteur ${siteId} non trouvé`);
      return null;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des coordonnées du capteur:",
        error
      );
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Historique des localisations
  // ---------------------------------------------------------------------------

  private static readonly AUTO_LOCATION_NAME_PREFIX = "auto created for device";

  /** Libellés de repli Site A, Site B, … (ordre chronologique de première apparition). */
  private static siteFallbackLabel(index: number): string {
    const letter = String.fromCharCode(65 + (index % 26));
    const cycle = Math.floor(index / 26);
    return cycle === 0 ? `Site ${letter}` : `Site ${letter}${cycle + 1}`;
  }

  private isAutoLocationName(name: string | null | undefined): boolean {
    if (!name) return true;
    return name
      .toLowerCase()
      .startsWith(AtmoMicroV2Service.AUTO_LOCATION_NAME_PREFIX);
  }

  /**
   * Agrège des observations (sans gapfill) en séjours par location_id.
   * Exposée pour les tests unitaires de la logique d'intervalles.
   */
  buildLocationStaysFromObservations(
    observations: MicrospotObservation[],
    options: {
      currentLocationId?: string | null;
      catalog?: Map<string, MicrospotLocation>;
    } = {}
  ): DeviceLocationStay[] {
    const withLocation = observations
      .filter((o) => o.location_id)
      .slice()
      .sort(
        (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
      );

    if (withLocation.length === 0) {
      return [];
    }

    // Détecter chevauchements : même timestamp, deux sites, tous deux mesurés.
    const byTime = new Map<string, MicrospotObservation[]>();
    for (const observation of withLocation) {
      const list = byTime.get(observation.time) ?? [];
      list.push(observation);
      byTime.set(observation.time, list);
    }
    for (const [time, rows] of byTime) {
      const measured = rows.filter((r) => this.observationHasMeasure(r));
      const locationIds = new Set(
        measured.map((r) => r.location_id).filter(Boolean)
      );
      if (locationIds.size > 1) {
        console.warn(
          `[AtmoMicro] Chevauchement multi-sites à ${time}: locations=${[
            ...locationIds,
          ].join(", ")}`
        );
      }
    }

    // Intervalles contigus le long de la timeline (changement de site = coupure).
    type OpenInterval = {
      locationId: string;
      start: string;
      end: string;
      lat: number;
      lon: number;
      rawName: string | null;
    };
    const rawIntervals: OpenInterval[] = [];
    let current: OpenInterval | null = null;

    for (const observation of withLocation) {
      const locationId = observation.location_id!;
      if (!current || current.locationId !== locationId) {
        if (current) {
          rawIntervals.push(current);
        }
        current = {
          locationId,
          start: observation.time,
          end: observation.time,
          lat: observation.lat,
          lon: observation.lon,
          rawName: observation.location_name,
        };
      } else {
        current.end = observation.time;
        // Garder les dernières coords / nom vus sur ce séjour.
        current.lat = observation.lat;
        current.lon = observation.lon;
        if (observation.location_name) {
          current.rawName = observation.location_name;
        }
      }
    }
    if (current) {
      rawIntervals.push(current);
    }

    // Regrouper par location_id (un site = N intervalles si A→B→A).
    const firstSeenOrder: string[] = [];
    const grouped = new Map<
      string,
      {
        intervals: DeviceLocationInterval[];
        lat: number;
        lon: number;
        rawName: string | null;
      }
    >();

    for (const interval of rawIntervals) {
      if (!grouped.has(interval.locationId)) {
        firstSeenOrder.push(interval.locationId);
        grouped.set(interval.locationId, {
          intervals: [],
          lat: interval.lat,
          lon: interval.lon,
          rawName: interval.rawName,
        });
      }
      const entry = grouped.get(interval.locationId)!;
      entry.intervals.push({ start: interval.start, end: interval.end });
      entry.lat = interval.lat;
      entry.lon = interval.lon;
      if (interval.rawName) {
        entry.rawName = interval.rawName;
      }
    }

    if (grouped.size < 2) {
      return [];
    }

    const catalog = options.catalog;
    const currentLocationId = options.currentLocationId ?? null;

    const stays: DeviceLocationStay[] = firstSeenOrder.map(
      (locationId, index) => {
        const entry = grouped.get(locationId)!;
        const meta = catalog?.get(locationId);
        const fromCatalog = Boolean(meta);
        const catalogName = meta?.name?.trim() || null;
        const useFallback =
          !catalogName || this.isAutoLocationName(catalogName);
        const obsFallback = this.isAutoLocationName(entry.rawName);

        const namedLabel =
          !useFallback && catalogName
            ? catalogName
            : !obsFallback && entry.rawName
              ? entry.rawName
              : null;
        const label =
          namedLabel ?? AtmoMicroV2Service.siteFallbackLabel(index);

        return {
          locationId,
          label,
          lat: meta?.lat ?? entry.lat,
          lon: meta?.lon ?? entry.lon,
          intervals: entry.intervals,
          isCurrent: currentLocationId === locationId,
          influence: meta?.influence ?? null,
          typology: meta?.typology ?? null,
          fromCatalog,
          rawName: entry.rawName,
          labelIsFallback: namedLabel === null,
        };
      }
    );

    // Actuel en premier, puis ordre chronologique de première apparition.
    stays.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) {
        return a.isCurrent ? -1 : 1;
      }
      return (
        firstSeenOrder.indexOf(a.locationId) -
        firstSeenOrder.indexOf(b.locationId)
      );
    });

    return stays;
  }

  /**
   * Historique des sites d'un capteur (multi location_id).
   * Source : observations daily sans gapfill ; enrichissement /lists/locations.
   */
  async fetchDeviceLocationHistory(params: {
    deviceId: string;
    startDate?: string;
    endDate?: string;
  }): Promise<DeviceLocationStay[]> {
    try {
      const end = params.endDate
        ? this.formatDateForHistoricalMode(params.endDate, true)
        : new Date().toISOString();
      const start = params.startDate
        ? this.formatDateForHistoricalMode(params.startDate, false)
        : new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

      const url =
        `${this.BASE_URL}/observations` +
        `?aggregation=daily` +
        `&device_id=${encodeURIComponent(params.deviceId)}` +
        `&variable=39` +
        `&from_date_time=${start}` +
        `&date_time=${end}` +
        `&decimals=1` +
        `&limit=${MAX_LIMIT}`;

      const [response, devices, locations] = await Promise.all([
        this.makeRequest(url),
        this.getCachedDevices().catch(() => [] as MicrospotDevice[]),
        this.getCachedLocations().catch(
          () => new Map<string, MicrospotLocation>()
        ),
      ]);

      if (!response || !Array.isArray(response)) {
        return [];
      }

      this.warnIfTruncated(
        response.length,
        MAX_LIMIT,
        `location history (capteur ${params.deviceId})`
      );

      const device = devices.find((d) => d.id === params.deviceId);
      return this.buildLocationStaysFromObservations(
        response as MicrospotObservation[],
        {
          currentLocationId: device?.location_id ?? null,
          catalog: locations,
        }
      );
    } catch (error) {
      console.error(
        "Erreur lors de la récupération de l'historique des localisations:",
        error
      );
      return [];
    }
  }

  // ---------------------------------------------------------------------------
  // Séries historiques
  // ---------------------------------------------------------------------------

  /**
   * Indique si une observation porte une mesure exploitable (corrigée ou brute).
   * Les lignes « vides » de gapfill ont value / value_ref / value_raw à null.
   */
  private observationHasMeasure(observation: MicrospotObservation): boolean {
    return (
      observation.value !== null ||
      observation.value_ref !== null ||
      (observation.value_raw !== null && observation.value_raw !== undefined)
    );
  }

  /**
   * Déduplique les observations historiques par timestamp.
   *
   * Avec `gapfill=true`, l'API construit une grille temporelle **par
   * location_id**. Un capteur déplacé (plusieurs sites sur la période, ex.
   * Neb-033) renvoie donc deux lignes au même `time` : la mesure réelle d'un
   * site et le null de gapfill de l'autre. Le transformateur du graphique
   * (`.find()` sur le timestamp) prend la première — souvent le null — ce qui
   * isole les points (connect: false) : la courbe se trace au début puis
   * disparaît alors que le survol montre encore les points.
   */
  private deduplicateObservationsByTime(
    observations: MicrospotObservation[]
  ): MicrospotObservation[] {
    const byTime = new Map<string, MicrospotObservation>();

    for (const observation of observations) {
      const existing = byTime.get(observation.time);
      if (!existing) {
        byTime.set(observation.time, observation);
        continue;
      }

      if (
        !this.observationHasMeasure(existing) &&
        this.observationHasMeasure(observation)
      ) {
        byTime.set(observation.time, observation);
      }
    }

    return Array.from(byTime.values()).sort(
      (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
    );
  }

  /** Série temporelle d'un capteur, pour le graphique du panneau de détail. */
  async fetchHistoricalData(params: {
    siteId: string;
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
  }): Promise<HistoricalDataPoint[]> {
    try {
      const variableIsoCode = this.getVariableIsoCode(params.pollutant);
      if (!variableIsoCode) {
        console.warn(`Polluant ${params.pollutant} non supporté par AtmoMicro`);
        return [];
      }

      const timeStepConfig = this.getTimeStepConfig(params.timeStep);
      if (!timeStepConfig) {
        console.warn(
          `Pas de temps ${params.timeStep} non supporté par AtmoMicro`
        );
        return [];
      }

      const from = this.formatDateForHistoricalMode(params.startDate, false);
      const to = this.formatDateForHistoricalMode(params.endDate, true);

      // corrections_detail (value_n1, is_n1/n2_applied) : exposé par l'API
      // microspot même sans jeton, demandé pour tous les visiteurs.
      const includeFields = 'raw_value,corrections_detail';

      const url =
        `${this.BASE_URL}/observations` +
        `?aggregation=${timeStepConfig.aggregation}` +
        `&device_id=${encodeURIComponent(params.siteId)}` +
        `&variable=${variableIsoCode}` +
        `&from_date_time=${from}` +
        `&date_time=${to}` +
        `&decimals=1` +
        `&include=${includeFields}` +
        // gapfill : renvoie tous les pas de temps de la période, pour que le
        // graphique montre les trous au lieu de relier deux points distants.
        // Attention : une grille par location_id → doublons si le capteur a
        // bougé ; voir deduplicateObservationsByTime.
        `&gapfill=true` +
        `&limit=${MAX_LIMIT}`;

      const response = await this.makeRequest(url);

      if (!response || !Array.isArray(response)) {
        console.warn("Aucune donnée historique reçue d'AtmoMicro");
        return [];
      }

      this.warnIfTruncated(
        response.length,
        MAX_LIMIT,
        `observations (capteur ${params.siteId})`
      );

      const observations = this.deduplicateObservationsByTime(
        response as MicrospotObservation[]
      );

      return observations.map((observation) => {
        const hasCorrection = observation.value !== null;
        const isN1Applied = observation.is_n1_applied === true;

        return {
          timestamp: observation.time,
          // null conservé : un créneau gapfill vide (panne, heure à venir) doit
          // rester un trou dans le graphique, pas un 0 µg/m³.
          value: observation.value_ref ?? null,
          unit: observation.unit,
          corrected_value: hasCorrection
            ? observation.value ?? undefined
            : undefined,
          raw_value: observation.value_raw ?? undefined,
          has_correction: hasCorrection,
          n1_value:
            isN1Applied && observation.value_n1 != null
              ? observation.value_n1
              : undefined,
          is_n1_applied: observation.is_n1_applied,
          is_n2_applied: observation.is_n2_applied,
        };
      });
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des données historiques AtmoMicro:",
        error
      );
      throw error;
    }
  }

  /**
   * Convertit une date de l'UI en ISO 8601 UTC.
   *
   * Reprise à l'identique de l'ancien service : l'API microspot accepte le même
   * format, et cette logique est alignée sur src/utils/historicalTimeRange.ts.
   */
  private formatDateForHistoricalMode(
    dateString: string,
    isEndDate: boolean = false
  ): string {
    const hasTimeComponent = /T\d{2}:\d{2}/.test(dateString);

    if (!hasTimeComponent) {
      const [year, month, day] = dateString.split("-").map(Number);

      if (isNaN(year) || isNaN(month) || isNaN(day)) {
        throw new Error(
          `Format de date invalide: ${dateString}. Format attendu: YYYY-MM-DD`
        );
      }

      // Date de fin : minuit local du jour suivant, pour couvrir la journée
      // entière une fois converti en UTC.
      if (isEndDate) {
        return new Date(year, month - 1, day + 1, 0, 0, 0, 0).toISOString();
      }

      return new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
    }

    // Heure déjà présente (périodes prédéfinies 3h/24h/7d/30d) : la préserver
    // telle quelle pour respecter exactement la période demandée.
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      throw new Error(`Date invalide: ${dateString}`);
    }

    return date.toISOString();
  }

  // ---------------------------------------------------------------------------
  // Mode temporel
  // ---------------------------------------------------------------------------

  /** Une tranche `/observations` — les appels sont indépendants et parallélisables. */
  private async fetchTemporalChunk(
    chunk: { startMs: number; endMs: number },
    timeStepConfig: TimeStepConfig,
    variableIsoCode: string
  ): Promise<MicrospotObservation[]> {
    const url =
      `${this.BASE_URL}/observations` +
      `?aggregation=${timeStepConfig.aggregation}` +
      `&variable=${variableIsoCode}` +
      `&from_date_time=${new Date(chunk.startMs).toISOString()}` +
      `&date_time=${new Date(chunk.endMs).toISOString()}` +
      `&decimals=1` +
      // include=raw_value même en mode temporel : sans lui, `value_raw` est
      // absent et la détection de correction devient impossible. C'est
      // précisément ce qui manquait à l'ancien service.
      `&include=raw_value` +
      `&limit=${MAX_LIMIT}`;

    const response = await this.makeRequest(url);

    if (!response || !Array.isArray(response)) {
      console.warn(
        `[AtmoMicro] Aucune donnée pour la tranche ${new Date(
          chunk.startMs
        ).toISOString()} -> ${new Date(chunk.endMs).toISOString()}`
      );
      return [];
    }

    this.warnIfTruncated(
      response.length,
      MAX_LIMIT,
      `observations (tranche ${new Date(chunk.startMs).toISOString()})`
    );

    return response as MicrospotObservation[];
  }

  /** Série de tous les capteurs sur une période, pour l'animation temporelle. */
  async fetchTemporalData(params: {
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
    sites?: string[];
  }): Promise<TemporalDataPoint[]> {
    const variableIsoCode = this.getVariableIsoCode(params.pollutant);
    if (!variableIsoCode) return [];

    const timeStepConfig = this.getTimeStepConfig(params.timeStep);
    if (!timeStepConfig) return [];

    const pollutantConfig = pollutants[params.pollutant];
    if (!pollutantConfig) {
      console.warn(`Polluant ${params.pollutant} non configuré`);
      return [];
    }

    const startISO = this.formatDateForHistoricalMode(params.startDate, false);
    const endISO = this.formatDateForHistoricalMode(params.endDate, true);

    const start = new Date(startISO);
    const end = new Date(endISO);

    // La taille de tranche dépend de l'agrégation : l'API plafonne à 50 000
    // lignes, et une tranche fixe de 30 jours dépasse ce plafond dès l'horaire.
    const chunkDays = CHUNK_DAYS_BY_AGGREGATION[timeStepConfig.aggregation];
    const chunkMs = chunkDays * 24 * 60 * 60 * 1000;

    const chunks: Array<{ startMs: number; endMs: number }> = [];
    for (
      let chunkStart = start.getTime();
      chunkStart < end.getTime();
      chunkStart += chunkMs
    ) {
      chunks.push({
        startMs: chunkStart,
        endMs: Math.min(chunkStart + chunkMs, end.getTime()),
      });
    }

    const observationsByTimestamp = new Map<string, MicrospotObservation[]>();
    const siteFilter = params.sites ? new Set(params.sites) : null;
    // Uniquement si le flag QAQC est on (sinon aucun appel locations/stations).
    const qaqcLocationIds = await this.getQaqcLocationIdsIfEnabled();

    // Les tranches n'ont aucune dépendance entre elles : les lancer ensemble
    // plutôt qu'en boucle `await` évite de payer N fois la latence (~20 s
    // chacune). Promise.allSettled conserve le contrat « une tranche en échec
    // ne condamne pas la période ».
    const chunkResults = await Promise.allSettled(
      chunks.map((chunk) =>
        this.fetchTemporalChunk(chunk, timeStepConfig, variableIsoCode)
      )
    );

    chunkResults.forEach((result, index) => {
      if (result.status === "rejected") {
        const { startMs, endMs } = chunks[index];
        // Une erreur de parsing JSON signale ici une réponse coupée en cours
        // de transfert (le serveur répond 200 puis interrompt le flux au-delà
        // d'une vingtaine de mégaoctets) : c'est un trou dans le graphique.
        console.warn(
          `[AtmoMicro] Échec de la tranche ${new Date(
            startMs
          ).toISOString()} -> ${new Date(endMs).toISOString()} ` +
            `— ces pas de temps manqueront au graphique:`,
          result.reason
        );
        return;
      }

      for (const observation of result.value) {
        if (siteFilter && !siteFilter.has(observation.id)) continue;

        const existing = observationsByTimestamp.get(observation.time);
        if (existing) {
          existing.push(observation);
        } else {
          observationsByTimestamp.set(observation.time, [observation]);
        }
      }
    });

    const temporalDataPoints: TemporalDataPoint[] = [];

    for (const [timestamp, observations] of observationsByTimestamp) {
      const devices: MeasurementDevice[] = [];
      const qualityLevels: Record<string, number> = {};
      let totalValue = 0;
      let validValues = 0;

      for (const observation of observations) {
        const displayValue = observation.value_ref;

        if (
          displayValue === null ||
          displayValue === undefined ||
          typeof displayValue !== "number" ||
          isNaN(displayValue)
        ) {
          continue;
        }

        // Aligné sur le fetch live : écarter les observations sans coords valides
        // (sinon crash Leaflet au seek TimeBar).
        if (!this.isValidCoordinate(observation.lat, observation.lon)) {
          continue;
        }

        if (
          qaqcLocationIds.size > 0 &&
          observation.location_id &&
          qaqcLocationIds.has(String(observation.location_id))
        ) {
          continue;
        }

        totalValue += displayValue;
        validValues++;

        const qualityLevel = getAirQualityLevel(
          displayValue,
          pollutantConfig.thresholds
        );
        qualityLevels[qualityLevel] = (qualityLevels[qualityLevel] || 0) + 1;

        const hasCorrection = observation.value !== null;
        const displayName = this.buildDisplayName({
          id: observation.id,
          name: observation.name,
          locationName: observation.location_name,
        });

        devices.push({
          id: observation.id,
          name: displayName,
          latitude: observation.lat,
          longitude: observation.lon,
          source: this.sourceCode,
          pollutant: params.pollutant,
          value: displayValue,
          unit: observation.unit,
          timestamp: observation.time,
          status: "active",
          qualityLevel,
          address: displayName,
          // `influence` n'est pas joint ici : le mode temporel n'affiche pas
          // l'adresse, et le cache locations n'est pas garanti chargé.
          departmentId: "",
          corrected_value: hasCorrection
            ? observation.value ?? undefined
            : undefined,
          raw_value: observation.value_raw ?? undefined,
          has_correction: hasCorrection,
        });
      }

      temporalDataPoints.push({
        timestamp,
        devices,
        deviceCount: devices.length,
        averageValue: validValues > 0 ? totalValue / validValues : 0,
        qualityLevels,
      });
    }

    temporalDataPoints.sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    return temporalDataPoints;
  }
}
