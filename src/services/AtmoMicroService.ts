import { BaseDataService } from "./BaseDataService";
import {
  MeasurementDevice,
  AtmoMicroSite,
  AtmoMicroMeasure,
  TemporalDataPoint,
  // AtmoMicroSitesResponse,
  // AtmoMicroMeasuresResponse,
  ATMOMICRO_POLLUTANT_MAPPING,
} from "../types";
import { getAirQualityLevel } from "../utils";
import { dedupeTemporalPoints } from "../utils/temporalPoints";
import { pollutants } from "../constants/pollutants";
import { featureFlags } from "../config/featureFlags";
import {
  getCachedQaqcRefStations,
  getLegacySiteQaqcExclusionReason,
  QaqcRefStation,
} from "../utils/atmoMicroStationQaqc";

export class AtmoMicroMeasuresUnavailableError extends Error {
  constructor(message: string = "ATMOMICRO_MEASURES_UNAVAILABLE") {
    super(message);
    this.name = "AtmoMicroMeasuresUnavailableError";
  }
}

export class AtmoMicroService extends BaseDataService {
  private readonly BASE_URL = "https://api.atmosud.org/observations/capteurs";
  private lastMeasuresUnavailable = false;
  
  // Cache STATIQUE partagé entre toutes les instances pour éviter les requêtes multiples
  // Les métadonnées (sites) changent rarement, donc cache long (30 minutes)
  private static sitesCache: AtmoMicroSite[] | null = null;
  private static lastSitesFetch: number = 0;
  private static readonly SITES_CACHE_DURATION = 30 * 60 * 1000; // 30 minutes - métadonnées changent rarement
  // Verrou pour éviter les appels API parallèles simultanés
  private static sitesFetchPromise: Promise<AtmoMicroSite[]> | null = null;


  // fonction pour logguer les sites exclus de l'affichage et la raison d'exclusion
  private logExcludedSites(
    excludedSites: Array<{ id_site: number; nom_site: string; reason: string }>,
    context: { pollutant: string; atmoMicroVariable: string }
  ): void {
    // Diagnostic seulement : NEXT_PUBLIC_HISTORICAL_MODE_LOGS=true (au build).
    if (!featureFlags.historicalModeLogs || excludedSites.length === 0) return;

    // DEBUG ETAPE 1:
    // Ces logs listent uniquement les capteurs presents dans capteurs/sites
    // mais exclus au moment du filtrage par variable (polluant demande).
    // Exemple: un site existe, mais ne mesure pas PM2.5 => il est exclu ici.
    console.groupCollapsed(
      `[AtmoMicro][DEBUG] ${excludedSites.length} capteur(s) exclus de l'affichage (source capteurs/sites) - polluant=${context.pollutant}, variable=${context.atmoMicroVariable}`
    );
    excludedSites.forEach((site) => {
      // Format volontairement compact pour faciliter le tri/copier-coller en investigation.
      console.log(
        `[AtmoMicro][EXCLUDED] id_site=${site.id_site} | nom_site="${site.nom_site}" | raison=${site.reason}`
      );
    });
    console.groupEnd();
  }

  private isValidCoordinate(lat: number, lon: number): boolean {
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

  private logPostFilterExcludedSites(
    excludedSites: Array<{ id_site: number; nom_site: string; reason: string }>,
    context: { pollutant: string; atmoMicroVariable: string }
  ): void {
    // Diagnostic seulement : NEXT_PUBLIC_HISTORICAL_MODE_LOGS=true (au build).
    if (!featureFlags.historicalModeLogs || excludedSites.length === 0) return;

    // DEBUG ETAPE 2:
    // Ces logs listent les capteurs qui ont passe le filtre capteurs/sites,
    // mais qui restent non affichables ensuite (ex: coordonnees invalides, incoherence site/mesure).
    console.groupCollapsed(
      `[AtmoMicro][DEBUG] ${excludedSites.length} capteur(s) exclus apres filtrage sites (non affiches sur carte) - polluant=${context.pollutant}, variable=${context.atmoMicroVariable}`
    );
    excludedSites.forEach((site) => {
      // Chaque ligne explique le "pourquoi" exact de l'ecartement pour ce capteur.
      console.log(
        `[AtmoMicro][POST_FILTER_EXCLUDED] id_site=${site.id_site} | nom_site="${site.nom_site}" | raison=${site.reason}`
      );
    });
    console.groupEnd();
  }

  constructor() {
    super("atmoMicro");
  }

  /**
   * Stations AtmoRef pour le filtre QAQC, ou [] si le flag est off / échec réseau.
   */
  private async getQaqcRefStationsIfEnabled(): Promise<QaqcRefStation[]> {
    if (!featureFlags.hideAtmoMicroStationQaqc) {
      return [];
    }
    return getCachedQaqcRefStations((url) => this.makeRequest(url));
  }

  // Expose l'état incident pour permettre à l'UI d'afficher un bandeau,
  // tout en conservant les marqueurs inactifs issus de capteurs/sites.
  isMeasuresUnavailableIncident(): boolean {
    return this.lastMeasuresUnavailable;
  }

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
      // Mapping du polluant vers le format AtmoMicro
      const atmoMicroVariable = this.getAtmoMicroVariable(params.pollutant);
      if (!atmoMicroVariable) {
        console.warn(`Polluant ${params.pollutant} non supporté par AtmoMicro`);
        return [];
      }

      // Configuration du pas de temps
      const timeStepConfig = this.getAtmoMicroTimeStepConfig(params.timeStep);
      if (!timeStepConfig) {
        console.warn(
          `Pas de temps ${params.timeStep} non supporté par AtmoMicro`
        );
        return [];
      }

      // Faire les appels API en parallèle.
      // En cas d'incident mesures/dernieres (204/vide), on continue avec [] pour
      // garder les capteurs grisés (inactifs) issus de capteurs/sites.
      // Les stations AtmoRef ne sont chargées que si le flag QAQC est actif.
      const [sitesResult, measuresResponse, qaqcStations] = await Promise.all([
        this.fetchSites(atmoMicroVariable),
        this.fetchMeasures(
          atmoMicroVariable,
          timeStepConfig.aggregation,
          timeStepConfig.delais
        ).catch((error: unknown) => {
          // Toute erreur sur mesures/dernieres : fallback sur capteurs/sites (marqueurs inactifs).
          // (204, corps vide, reseau, HTTP, JSON invalide, etc.)
          this.lastMeasuresUnavailable = true;
          if (!(error instanceof AtmoMicroMeasuresUnavailableError)) {
            console.warn(
              "[AtmoMicro] mesures/dernieres indisponible, fallback sites uniquement:",
              error
            );
          }
          return [];
        }),
        this.getQaqcRefStationsIfEnabled(),
      ]);
      const { filteredSites: sitesResponse, excludedSites } = sitesResult;
      const filterQaqc = featureFlags.hideAtmoMicroStationQaqc;


      // Log des sites exclus de l'affichage et la raison d'exclusion
      this.logExcludedSites(excludedSites, {
        pollutant: params.pollutant,
        atmoMicroVariable,
      });

      if (!Array.isArray(sitesResponse)) {
        console.warn("Réponse sites AtmoMicro invalide");
        return [];
      }

      // Une mesure sans aucune valeur exploitable vaut « pas de mesure » : le
      // site passe à l'étape 2 (marqueur gris) au lieu d'afficher un faux 0.
      const measuresList: AtmoMicroMeasure[] = (
        Array.isArray(measuresResponse) ? measuresResponse : []
      ).filter(
        (measure) =>
          this.resolveMeasureValues(measure, timeStepConfig.aggregation)
            .displayValue !== undefined
      );
      if (!Array.isArray(measuresResponse)) {
        this.lastMeasuresUnavailable = true;
        console.warn(
          "[AtmoMicro] Format mesures/dernieres inattendu, fallback sites uniquement"
        );
      }

      // Créer un map des mesures par ID de site pour un accès rapide
      const measuresMap = new Map<number, AtmoMicroMeasure>();
      measuresList.forEach((measure) => {
        measuresMap.set(measure.id_site, measure);
      });

      // Créer un map des sites par ID pour un accès rapide
      const sitesMap = new Map<number, AtmoMicroSite>();
      sitesResponse.forEach((site) => {
        sitesMap.set(site.id_site, site);
      });

      // Transformer les données en MeasurementDevice
      const devices: MeasurementDevice[] = [];
      const postFilterExcludedSites: Array<{
        id_site: number;
        nom_site: string;
        reason: string;
      }> = [];

      // 1. Traiter d'abord les sites avec des mesures récentes (coordonnées à jour)
      for (const measure of measuresList) {
        const site = sitesMap.get(measure.id_site);

        if (site) {
          // Site avec mesure disponible - utiliser les coordonnées de mesures/dernieres
          const pollutant = pollutants[params.pollutant];

          // Déterminer quelle valeur utiliser
          const {
            displayValue: resolvedValue,
            correctedValue,
            rawValue,
            hasCorrection,
          } = this.resolveMeasureValues(
            measure,
            timeStepConfig.aggregation
          );
          const displayValue = resolvedValue ?? 0;

          const qualityLevel = getAirQualityLevel(
            displayValue,
            pollutant.thresholds
          );

          // IMPORTANT DEBUG:
          // On ne log que les capteurs non affichables apres capteurs/sites.
          // Ici, un capteur est ecarte si ses coordonnees sont invalides, car Leaflet ne pourra pas l'afficher correctement.
          if (!this.isValidCoordinate(measure.lat, measure.lon)) {
            postFilterExcludedSites.push({
              id_site: measure.id_site,
              nom_site: site.nom_site,
              reason: `coordonnees invalides dans mesures/dernieres (lat=${measure.lat}, lon=${measure.lon})`,
            });
            continue;
          }

          if (filterQaqc) {
            const qaqcReason = getLegacySiteQaqcExclusionReason({
              lat: measure.lat,
              lon: measure.lon,
              locationName: site.nom_site,
              codeStationCommun: site.code_station_commun,
              stations: qaqcStations,
            });
            if (qaqcReason) {
              postFilterExcludedSites.push({
                id_site: measure.id_site,
                nom_site: site.nom_site,
                reason: `colocation station ref QAQC (${qaqcReason})`,
              });
              continue;
            }
          }

          devices.push({
            id: measure.id_site.toString(),
            name: site.nom_site,
            latitude: measure.lat, // Coordonnées à jour depuis mesures/dernieres
            longitude: measure.lon, // Coordonnées à jour depuis mesures/dernieres
            source: this.sourceCode,
            pollutant: params.pollutant,
            value: displayValue, // Valeur affichée sur le marqueur
            unit: measure.unite,
            timestamp: measure.time,
            status: "active",
            // Propriétés supplémentaires pour le marqueur
            qualityLevel,
            address: `${site.nom_site}, ${site.influence}`,
            departmentId: site.code_station_commun || "",
            // Propriétés pour les valeurs corrigées
            corrected_value: correctedValue,
            raw_value: rawValue,
            has_correction: hasCorrection,
          } as MeasurementDevice & {
            qualityLevel: string;
            address: string;
            departmentId: string;
            corrected_value?: number;
            raw_value?: number;
            has_correction?: boolean;
          });
        } else {
          postFilterExcludedSites.push({
            id_site: measure.id_site,
            nom_site: `site_${measure.id_site}`,
            reason:
              "mesure recue mais site absent du sous-ensemble filtre de capteurs/sites",
          });
        }
      }

      // 2. Ajouter les sites sans mesures récentes (coordonnées potentiellement obsolètes)
      for (const site of sitesResponse) {
        // Vérifier si ce site n'a pas déjà été traité (pas de mesure récente)
        if (!measuresMap.has(site.id_site)) {
          if (!this.isValidCoordinate(site.lat, site.lon)) {
            postFilterExcludedSites.push({
              id_site: site.id_site,
              nom_site: site.nom_site,
              reason: `coordonnees invalides dans capteurs/sites (lat=${site.lat}, lon=${site.lon})`,
            });
            continue;
          }

          if (filterQaqc) {
            const qaqcReason = getLegacySiteQaqcExclusionReason({
              lat: site.lat,
              lon: site.lon,
              locationName: site.nom_site,
              codeStationCommun: site.code_station_commun,
              stations: qaqcStations,
            });
            if (qaqcReason) {
              postFilterExcludedSites.push({
                id_site: site.id_site,
                nom_site: site.nom_site,
                reason: `colocation station ref QAQC (${qaqcReason})`,
              });
              continue;
            }
          }

          devices.push({
            id: site.id_site.toString(),
            name: site.nom_site,
            latitude: site.lat, // Coordonnées potentiellement obsolètes depuis sites
            longitude: site.lon, // Coordonnées potentiellement obsolètes depuis sites
            source: this.sourceCode,
            pollutant: params.pollutant,
            value: 0,
            unit: "µg/m³",
            timestamp: new Date().toISOString(),
            status: "inactive",
            // Propriétés supplémentaires pour le marqueur
            qualityLevel: "default",
            address: `${site.nom_site}, ${site.influence}`,
            departmentId: site.code_station_commun || "",
          } as MeasurementDevice & {
            qualityLevel: string;
            address: string;
            departmentId: string;
          });
        }
      }

      // Log des sites exclus apres filtrage sites (non affiches sur carte)
      this.logPostFilterExcludedSites(postFilterExcludedSites, {
        pollutant: params.pollutant,
        atmoMicroVariable,
      });

      return devices;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des données AtmoMicro:",
        error
      );
      throw error;
    }
  }

  private async fetchSites(
    variable: string
  ): Promise<{
    filteredSites: AtmoMicroSite[];
    excludedSites: Array<{ id_site: number; nom_site: string; reason: string }>;
  }> {
    // OPTIMISATION: Utiliser le cache au lieu de faire un appel API direct
    // Le cache contient déjà tous les sites avec métadonnées
    const allSites = await this.getCachedAllSites();
    
    // Filtrer les sites pour ne garder que ceux qui mesurent cette variable
    const filteredSites: AtmoMicroSite[] = [];
    const excludedSites: Array<{
      id_site: number;
      nom_site: string;
      reason: string;
    }> = [];

    allSites.forEach((site) => {
      if (!site.variables) {
        excludedSites.push({
          id_site: site.id_site,
          nom_site: site.nom_site,
          reason: "variables absentes ou vides dans capteurs/sites",
        });
        return;
      }
      
      // Vérifier si la variable est présente dans la liste des variables du site
      // Les variables sont stockées comme une chaîne séparée par des virgules (ex: "PM10, PM2.5, PM1")
      const variablesList = site.variables.split(",").map((v) => v.trim());
      const hasRequestedVariable = variablesList.includes(variable.toUpperCase());

      if (!hasRequestedVariable) {
        excludedSites.push({
          id_site: site.id_site,
          nom_site: site.nom_site,
          reason: `variable demandee absente (${variable.toUpperCase()}) ; variables site=[${variablesList.join(", ")}]`,
        });
        return;
      }

      filteredSites.push(site);
    });
    
    return { filteredSites, excludedSites };
  }

  // `valeur` porte la valeur corrigée, `valeur_brute` la mesure du capteur.
  // Deux pièges côté API : la correction n'est calculée qu'à l'agrégation
  // `horaire` (`valeur` vaut toujours `null` en `brute` et `quart-horaire`), et
  // `valeur_brute` n'est renvoyé que si la requête a passé `valeur_brute=true`.
  // On se fie donc à la seule présence d'une valeur corrigée exploitable : tester
  // `valeur_brute !== null` faisait passer un champ absent (`undefined`) pour une
  // valeur brute et annonçait une correction inexistante.
  private resolveMeasureValues(
    measure: {
      valeur?: number | null;
      valeur_ref?: number | null;
      valeur_brute?: number | null;
    },
    aggregation: string
  ): {
    displayValue: number | undefined;
    correctedValue: number | undefined;
    rawValue: number | undefined;
    hasCorrection: boolean;
  } {
    const toFinite = (value: unknown): number | undefined =>
      typeof value === "number" && Number.isFinite(value) ? value : undefined;

    const correctedValue = toFinite(measure.valeur);
    const rawValue = toFinite(measure.valeur_brute);
    const refValue = toFinite(measure.valeur_ref);

    return {
      // En quart-horaire, `valeur_ref` porte la meilleure valeur disponible.
      displayValue:
        aggregation === "quart-horaire"
          ? refValue ?? rawValue ?? correctedValue
          : correctedValue ?? rawValue,
      correctedValue,
      rawValue,
      hasCorrection: correctedValue !== undefined,
    };
  }

  private async fetchMeasures(
    variable: string,
    aggregation: string,
    delais: number
  ): Promise<AtmoMicroMeasure[]> {
    // Important: demander au moins 1 décimale pour éviter une troncature entière côté API.
    // Le rendu carte arrondit ensuite à l'entier le plus proche dans createCustomIcon.
    const url = `${this.BASE_URL}/mesures/dernieres?format=json&download=false&nb_dec=1&valeur_brute=true&type_capteur=true&variable=${variable}&aggregation=${aggregation}&delais=${delais}`;
    const response = await this.makeRequest(url);

    // Incident métier connu: API disponible mais sans données mesures/dernieres.
    if (response === null) {
      throw new AtmoMicroMeasuresUnavailableError();
    }

    if (!Array.isArray(response)) {
      throw new Error("Format de réponse inattendu pour mesures/dernieres");
    }

    if (response.length === 0) {
      throw new AtmoMicroMeasuresUnavailableError();
    }

    return response;
  }

  private getAtmoMicroVariable(pollutant: string): string | null {
    // Mapping de nos codes vers les variables AtmoMicro
    const variableMapping: Record<string, string> = {
      pm25: "pm2.5",
      pm10: "pm10",
      pm1: "pm1",
      no2: "no2",
      o3: "o3",
      so2: "so2",
    };

    return variableMapping[pollutant] || null;
  }

  private getAtmoMicroTimeStepConfig(
    timeStep: string
  ): { aggregation: string; delais: number } | null {
    // Configuration des pas de temps supportés par AtmoMicro
    const timeStepConfigs: Record<
      string,
      { aggregation: string; delais: number }
    > = {
      instantane: { aggregation: "brute", delais: 181 }, // Scan -> brute avec délai 181 minutes
      deuxMin: { aggregation: "brute", delais: 3 }, // ≤ 2 minutes -> brute avec délai 181 minutes
      quartHeure: { aggregation: "quart-horaire", delais: 19 }, // 15 minutes -> quart-horaire avec délai 19 minutes
      heure: { aggregation: "horaire", delais: 64 }, // Heure -> horaire avec délai 64 minutes
      // jour: Pas supporté par AtmoMicro
    };

    return timeStepConfigs[timeStep] || null;
  }

  // Méthode pour récupérer tous les sites avec cache STATIQUE partagé et verrou
  private async getCachedAllSites(): Promise<AtmoMicroSite[]> {
    const now = Date.now();
    const cacheValid = AtmoMicroService.sitesCache &&
      now - AtmoMicroService.lastSitesFetch < AtmoMicroService.SITES_CACHE_DURATION;

    // Vérifier si le cache STATIQUE est valide
    if (cacheValid && AtmoMicroService.sitesCache) {
      return AtmoMicroService.sitesCache;
    }

    // Si un fetch est déjà en cours, attendre sa completion au lieu d'en lancer un nouveau
    if (AtmoMicroService.sitesFetchPromise) {
      return await AtmoMicroService.sitesFetchPromise;
    }

    // Récupérer tous les sites et mettre à jour le cache STATIQUE
    
    // Créer une promesse partagée pour éviter les appels parallèles
    AtmoMicroService.sitesFetchPromise = (async () => {
      try {
        // Récupérer tous les sites actifs (sans filtre de variable)
        const url = `${this.BASE_URL}/sites?format=json&actifs=2880`;
        const sites = await this.makeRequest(url);
        const sitesArray = Array.isArray(sites) ? sites : [];
        AtmoMicroService.sitesCache = sitesArray;
        AtmoMicroService.lastSitesFetch = Date.now();
        return sitesArray;
      } finally {
        // Libérer le verrou une fois terminé
        AtmoMicroService.sitesFetchPromise = null;
      }
    })();

    return await AtmoMicroService.sitesFetchPromise;
  }

  // Méthode pour récupérer les variables disponibles d'un site
  async fetchSiteVariables(siteId: string): Promise<{
    variables: Record<
      string,
      { label: string; code_iso: string; en_service: boolean }
    >;
    sensorModel?: string;
  }> {
    try {
      // Utiliser le cache au lieu de faire un appel API par site
      const allSites = await this.getCachedAllSites();
      const site = allSites.find((s) => s.id_site.toString() === siteId);

      if (!site) {
        console.warn(`Site ${siteId} non trouvé dans le cache`);
        return { variables: {} };
      }

      // Parser la chaîne de variables (ex: "PM10, PM2.5, Air Pres., Air Temp., Air Hum., PM1")
      const variablesString = site.variables;
      const availableVariables: Record<
        string,
        { label: string; code_iso: string; en_service: boolean }
      > = {};

      // Extraire les variables et les mapper vers nos codes de polluants
      const variableList = variablesString.split(",").map((v) => v.trim());

      for (const variable of variableList) {
        const pollutantCode = ATMOMICRO_POLLUTANT_MAPPING[variable];
        if (pollutantCode && pollutants[pollutantCode]) {
          availableVariables[pollutantCode] = {
            label: pollutants[pollutantCode].name,
            code_iso: variable,
            en_service: true, // On suppose que si la variable est listée, elle est en service
          };
        }
      }

      // Récupérer le modèle du capteur
      const sensorModel = site.modele_capteur || undefined;

      return {
        variables: availableVariables,
        sensorModel,
      };
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des variables du site:",
        error
      );
      throw error;
    }
  }

  // Méthode pour récupérer le pas de temps par défaut d'un capteur
  async fetchSensorTimeStep(
    siteId: string,
    pollutant: string
  ): Promise<number | null> {
    try {
      // Mapping du polluant vers le format AtmoMicro
      const atmoMicroVariable = this.getAtmoMicroVariable(pollutant);
      if (!atmoMicroVariable) {
        console.warn(`Polluant ${pollutant} non supporté par AtmoMicro`);
        return null;
      }

      // Récupérer les dernières mesures pour ce site et ce polluant
      const url = `${this.BASE_URL}/mesures/dernieres?id_site=${siteId}&format=json&download=false&nb_dec=0&variable=${atmoMicroVariable}&valeur_brute=false&type_capteur=false&detail_position=false`;
      const response = await this.makeRequest(url);

      // Vérifier si on a une réponse valide
      if (!response || !Array.isArray(response) || response.length === 0) {
        console.warn(`Aucune mesure trouvée pour le site ${siteId}`);
        return null;
      }

      // Extraire le pas de temps (en secondes) de la première mesure
      const firstMeasure = response[0];
      const timeStep = firstMeasure.pas_de_temps;

      return typeof timeStep === "number" ? timeStep : null;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération du pas de temps du capteur:",
        error
      );
      return null;
    }
  }

  // Méthode pour récupérer les coordonnées d'un site AtmoMicro
  async fetchSiteCoordinates(
    siteId: string
  ): Promise<{ latitude: number; longitude: number } | null> {
    try {
      // Récupérer les dernières mesures pour obtenir les coordonnées à jour
      // Utiliser n'importe quel polluant pour récupérer les coordonnées
      const url = `${this.BASE_URL}/mesures/dernieres?id_site=${siteId}&format=json&download=false&nb_dec=0&variable=PM25&valeur_brute=false&type_capteur=false&detail_position=false`;
      const response = await this.makeRequest(url);

      // Vérifier si on a une réponse valide
      if (!response || !Array.isArray(response) || response.length === 0) {
        // Si pas de mesures récentes, essayer avec l'API sites
        const sitesUrl = `${this.BASE_URL}/sites?format=json&download=false`;
        const sitesResponse = await this.makeRequest(sitesUrl);

        if (sitesResponse && Array.isArray(sitesResponse)) {
          const site = sitesResponse.find(
            (s: AtmoMicroSite) => s.id_site.toString() === siteId
          );
          if (site) {
            return {
              latitude: site.lat,
              longitude: site.lon,
            };
          }
        }

        console.warn(`Site ${siteId} non trouvé`);
        return null;
      }

      // Utiliser les coordonnées de la première mesure (les plus récentes)
      const firstMeasure = response[0];
      if (firstMeasure.lat && firstMeasure.lon) {
        return {
          latitude: firstMeasure.lat,
          longitude: firstMeasure.lon,
        };
      }

      return null;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des coordonnées du site:",
        error
      );
      return null;
    }
  }

  // Méthode pour récupérer les données historiques d'un site
  async fetchHistoricalData(params: {
    siteId: string;
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
  }): Promise<Array<{ timestamp: string; value: number; unit: string }>> {
    try {
      // Mapping du polluant vers le format AtmoMicro
      const atmoMicroVariable = this.getAtmoMicroVariable(params.pollutant);
      if (!atmoMicroVariable) {
        console.warn(`Polluant ${params.pollutant} non supporté par AtmoMicro`);
        return [];
      }

      // Configuration du pas de temps
      const timeStepConfig = this.getAtmoMicroTimeStepConfig(params.timeStep);
      if (!timeStepConfig) {
        console.warn(
          `Pas de temps ${params.timeStep} non supporté par AtmoMicro`
        );
        return [];
      }

      // Formater les dates pour AtmoMicro (format YYYY-MM-DDTHH:mm:ss.sssZ)
      const formattedStartDate = this.formatDateForHistoricalMode(
        params.startDate,
        false
      );
      const formattedEndDate = this.formatDateForHistoricalMode(
        params.endDate,
        true
      );

      // Construire l'URL pour les données historiques avec les bons paramètres
      const url = `${this.BASE_URL}/mesures?id_site=${params.siteId}&format=json&download=false&nb_dec=1&valeur_brute=true&variable=${atmoMicroVariable}&type_capteur=true&aggregation=${timeStepConfig.aggregation}&debut=${formattedStartDate}&fin=${formattedEndDate}`;

      const response = await this.makeRequest(url);

      if (!response || !Array.isArray(response)) {
        console.warn("Aucune donnée historique reçue d'AtmoMicro");
        return [];
      }

      // Transformer les données historiques. Un pas de temps sans aucune
      // valeur est un trou dans la courbe, pas un point à 0.
      const historicalData = response.flatMap((measure: any) => {
        const {
          displayValue,
          correctedValue,
          rawValue,
          hasCorrection,
        } = this.resolveMeasureValues(measure, timeStepConfig.aggregation);
        if (displayValue === undefined) return [];
        const value = displayValue;

        return [
          {
            timestamp: measure.time,
            value,
            unit: measure.unite,
            // Propriétés pour les données corrigées
            corrected_value: correctedValue,
            raw_value: rawValue,
            has_correction: hasCorrection,
          },
        ];
      });

      return historicalData;
    } catch (error) {
      console.error(
        "Erreur lors de la récupération des données historiques AtmoMicro:",
        error
      );
      throw error;
    }
  }

  // Méthode pour récupérer les données temporelles pour la visualisation historique
  async fetchTemporalData(params: {
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
    sites?: string[]; // Sites spécifiques si nécessaire
  }): Promise<TemporalDataPoint[]> {
    // Mapping du polluant vers le format AtmoMicro
    const atmoMicroVariable = this.getAtmoMicroVariable(params.pollutant);
    if (!atmoMicroVariable) return [];

    // Configuration du pas de temps
    const timeStepConfig = this.getAtmoMicroTimeStepConfig(params.timeStep);
    if (!timeStepConfig) return [];

    // OPTIMISATION : Récupérer directement toutes les mesures historiques
    // sans passer par la récupération des sites
    const temporalDataPoints = await this.fetchTemporalDataOptimized({
      variable: atmoMicroVariable,
      aggregation: timeStepConfig.aggregation,
      startDate: params.startDate,
      endDate: params.endDate,
      pollutant: params.pollutant,
      sites: params.sites,
    });

    return temporalDataPoints;
  }

  // Fonction pour formater les dates selon les besoins du mode historique
  private formatDateForHistoricalMode(
    dateString: string,
    isEndDate: boolean = false
  ): string {
    // Vérifier si la chaîne contient une composante horaire
    const hasTimeComponent = /T\d{2}:\d{2}/.test(dateString);

    if (!hasTimeComponent) {
      // Si pas d'heure, traiter comme une date locale (YYYY-MM-DD)
      // Parser la date locale
      const [year, month, day] = dateString.split("-").map(Number);

      if (isNaN(year) || isNaN(month) || isNaN(day)) {
        throw new Error(
          `Format de date invalide: ${dateString}. Format attendu: YYYY-MM-DD`
        );
      }

      // CORRECTION : Créer une date locale d'abord, puis convertir en UTC
      // Pour la date de début : minuit local = 23h UTC la veille (si UTC+1)
      // Pour la date de fin : minuit local du jour suivant = 23h UTC du jour sélectionné (si UTC+1)
      // Exemple : date de fin "02/12/2025" → minuit local du 3 = 23h UTC du 2 décembre
      // Cela garantit que la date de fin est toujours après la date de début
      if (isEndDate) {
        // Date de fin : créer minuit local du jour suivant pour couvrir toute la journée
        // La conversion en UTC donne 23h UTC du jour sélectionné
        const localNextDay = new Date(year, month - 1, day + 1, 0, 0, 0, 0);
        return localNextDay.toISOString();
      } else {
        // Date de début : créer minuit local, la conversion en UTC donne automatiquement 23h UTC la veille
        const localDate = new Date(year, month - 1, day, 0, 0, 0, 0);
        return localDate.toISOString();
      }
    }

    // Si la date contient déjà une heure, la préserver telle quelle
    // C'est le cas pour les périodes prédéfinies (3h, 24h, 7d, 30d) qui arrivent avec l'heure exacte
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      throw new Error(`Date invalide: ${dateString}`);
    }

    // Préserver l'heure existante - ne pas forcer à 00:00:00 ou 23:59:59
    // Cela permet de respecter exactement la période demandée (ex: 24h exactement)
    return date.toISOString();
  }

  // Méthode optimisée pour récupérer les données temporelles historiques
  private async fetchTemporalDataOptimized(params: {
    variable: string;
    aggregation: string;
    startDate: string;
    endDate: string;
    pollutant: string;
    sites?: string[];
  }): Promise<TemporalDataPoint[]> {
    const { variable, aggregation, startDate, endDate, pollutant, sites } =
      params;

    // Diviser la période en tranches pour éviter les timeouts
    const temporalDataPoints: TemporalDataPoint[] = [];
    const chunkSize = 30; // 30 jours par tranche (plus efficace que 7 jours)
    const filterQaqc = featureFlags.hideAtmoMicroStationQaqc;
    const qaqcStations = await this.getQaqcRefStationsIfEnabled();

    // CORRECTION : Convertir les dates locales en UTC correctement
    const startDateISO = this.formatDateForHistoricalMode(startDate, false);
    const endDateISO = this.formatDateForHistoricalMode(endDate, true);

    // Parser les dates ISO pour calculer les chunks
    const start = new Date(startDateISO);
    const end = new Date(endDateISO);

    // Calculer le nombre de tranches
    const totalDays = Math.ceil(
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    );
    const chunks = Math.ceil(totalDays / chunkSize);


    // Traiter chaque tranche
    for (let i = 0; i < chunks; i++) {
      // CORRECTION : Utiliser UTC pour éviter les décalages de fuseau horaire
      const chunkStart = new Date(
        start.getTime() + i * chunkSize * 24 * 60 * 60 * 1000
      );

      // La tranche finit là où commence la suivante : avec `chunkSize - 1`, il
      // manquait 24 h à chaque jonction. Le point de jonction, s'il revient
      // dans les deux tranches, est dédoublonné après la boucle.
      const chunkEnd = new Date(
        chunkStart.getTime() + chunkSize * 24 * 60 * 60 * 1000
      );

      // S'assurer qu'on ne dépasse pas la date de fin
      if (chunkEnd > end) {
        chunkEnd.setTime(end.getTime());
      }


      try {
        // Les dates sont déjà en UTC et formatées correctement, utiliser directement
        // Pour la première tranche, utiliser les dates exactes formatées
        // Pour la dernière tranche, utiliser la date de fin exacte
        const isFirstChunk = i === 0;
        const isLastChunk = i === chunks - 1;

        const formattedChunkStart = isFirstChunk
          ? startDateISO // Utiliser la date de début formatée initialement
          : chunkStart.toISOString();

        const formattedChunkEnd = isLastChunk
          ? endDateISO // Utiliser la date de fin formatée initialement
          : chunkEnd.toISOString();

        // Construire l'URL optimisée selon votre exemple
        const url = `${this.BASE_URL}/mesures?debut=${formattedChunkStart}&fin=${formattedChunkEnd}&format=json&download=false&nb_dec=0&variable=${variable}&valeur_brute=false&aggregation=${aggregation}&type_capteur=false`;


        const response = await this.makeRequest(url);

        if (!response || !Array.isArray(response)) {
          console.warn(`Aucune donnée pour la tranche ${i + 1}`);
          continue;
        }

        // Filtrer par sites si spécifiés
        const filteredResponse = sites
          ? response.filter((measure: any) =>
              sites.includes(measure.id_site.toString())
            )
          : response;

        // Grouper les mesures par timestamp
        const measuresByTimestamp = new Map<string, any[]>();

        filteredResponse.forEach((measure: any) => {
          const timestamp = measure.time;
          if (!measuresByTimestamp.has(timestamp)) {
            measuresByTimestamp.set(timestamp, []);
          }
          measuresByTimestamp.get(timestamp)!.push(measure);
        });

        // Créer les points temporels
        for (const [timestamp, measures] of measuresByTimestamp) {
          const devices: MeasurementDevice[] = [];
          let totalValue = 0;
          let validValues = 0;
          const qualityLevels: Record<string, number> = {};

          measures.forEach((measure: any) => {
            const { displayValue, correctedValue, rawValue, hasCorrection } =
              this.resolveMeasureValues(measure, aggregation);

            // Ne créer le device que si la valeur est valide
            if (
              displayValue === null ||
              displayValue === undefined ||
              isNaN(displayValue) ||
              typeof displayValue !== "number"
            ) {
              return;
            }

            // Même garde que le chemin live (mesures/dernieres) : sans lat/lon
            // valides Leaflet plante (`latlng is null`) au seek TimeBar.
            if (!this.isValidCoordinate(measure.lat, measure.lon)) {
              return;
            }

            if (filterQaqc) {
              const qaqcReason = getLegacySiteQaqcExclusionReason({
                lat: measure.lat,
                lon: measure.lon,
                locationName: measure.nom_site,
                stations: qaqcStations,
              });
              if (qaqcReason) {
                return;
              }
            }

            totalValue += displayValue;
            validValues++;

            const pollutantConfig = pollutants[pollutant];
            if (!pollutantConfig) {
              return; // Ignorer si le polluant n'est pas configuré
            }

            const qualityLevel = getAirQualityLevel(
              displayValue,
              pollutantConfig.thresholds
            );

            // Compter les niveaux de qualité
            qualityLevels[qualityLevel] =
              (qualityLevels[qualityLevel] || 0) + 1;

            devices.push({
              id: measure.id_site.toString(),
              name: measure.nom_site, // Nom du site directement dans la réponse
              latitude: measure.lat, // Coordonnées directement dans la réponse
              longitude: measure.lon, // Coordonnées directement dans la réponse
              source: this.sourceCode,
              pollutant: pollutant,
              value: displayValue,
              unit: measure.unite,
              timestamp: measure.time,
              status: "active",
              qualityLevel,
              address: `${measure.nom_site}`, // Adresse simplifiée
              departmentId: "", // Pas disponible dans cette API
              corrected_value: correctedValue,
              raw_value: rawValue,
              has_correction: hasCorrection,
            } as MeasurementDevice & {
              qualityLevel: string;
              address: string;
              departmentId: string;
              corrected_value?: number;
              raw_value?: number;
              has_correction?: boolean;
            });
          });

          const averageValue = validValues > 0 ? totalValue / validValues : 0;

          temporalDataPoints.push({
            timestamp,
            devices,
            deviceCount: devices.length,
            averageValue,
            qualityLevels,
          });
        }

      } catch (error) {
        // Erreur silencieuse pour cette tranche, continuer avec les autres
        // Continuer avec les autres tranches même en cas d'erreur
      }
    }

    // Trier les points temporels par timestamp
    const uniquePoints = dedupeTemporalPoints(temporalDataPoints);
    uniquePoints.sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    return uniquePoints;
  }
}
