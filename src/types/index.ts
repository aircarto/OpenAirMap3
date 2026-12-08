// Types pour les sources de données
export interface SubSource {
  name: string;
  code: string;
  activated: boolean;
  supportedTimeSteps?: string[];
}

export interface Source {
  name: string;
  code: string;
  activated: boolean;
  isGroup?: boolean;
  subSources?: Record<string, SubSource>;
  supportedTimeSteps?: string[];
}

export interface Sources {
  [key: string]: Source;
}

// Types pour les seuils de qualité de l'air
export interface Seuil {
  code: string;
  min: number;
  max: number;
}

export interface Seuils {
  bon: Seuil;
  moyen: Seuil;
  degrade: Seuil;
  mauvais: Seuil;
  tresMauvais: Seuil;
  extrMauvais: Seuil;
}

// Types pour les polluants
export type PollutantCategory = "polluant" | "bruit" | "chaleur";

export interface Pollutant {
  name: string;
  code: string;
  unit: string;
  thresholds: Seuils;
  supportedTimeSteps?: string[];
  /** Si false, le polluant n'apparaît pas dans le sélecteur global (défaut: true) */
  activated?: boolean;
  /** Groupe d'affichage dans le menu (polluant / bruit / chaleur) */
  category: PollutantCategory;
}

// Types pour les pas de temps
export interface TimeStep {
  name: string;
  code: string;
  value: number; // en minutes
}

// Types pour les appareils de mesure
export interface MeasurementDevice {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  source: string;
  pollutant: string;
  value: number;
  unit: string;
  timestamp: string;
  status: "active" | "inactive" | "error";
  // Propriétés optionnelles pour les marqueurs
  qualityLevel?: string; // bon, moyen, degrade, mauvais, tresMauvais, extrMauvais, default
  address?: string;
  departmentId?: string;
  // Propriétés pour les valeurs corrigées (AtmoMicro)
  corrected_value?: number; // Valeur corrigée si disponible
  raw_value?: number; // Valeur brute originale
  has_correction?: boolean; // Indique si une correction a été appliquée
}

// Types spécifiques pour SignalAir
export interface SignalAirProperties {
  signalType: string;
  signalCreatedAt: string;
  signalDate?: string;
  signalDuration: string;
  signalHasSymptoms: string;
  signalSymptoms: string;
  signalDescription: string;
  symptomsDetails?: string;
  nuisanceOrigin?: string;
  nuisanceOriginDescription?: string;
  nuisanceLevel?: string;
  industrialSource?: string;
  city?: string;
  cityCode?: string;
  postalCode?: string;
  countryCode?: string;
  locationHint?: string;
  groupName?: string;
  groupId?: string;
  declarationId?: string;
  photoUrl?: string;
  remarks?: string;
}

// Nouveau type pour les signalements SignalAir
export interface SignalAirReport {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  source: string;
  signalType: string;
  timestamp: string;
  status: "active" | "inactive" | "error";
  // Propriétés optionnelles pour les marqueurs
  qualityLevel?: string; // bon, moyen, degrade, mauvais, tresMauvais, extrMauvais, default
  address?: string;
  departmentId?: string;
  // Propriétés spécifiques à SignalAir
  signalCreatedAt: string;
  signalDate?: string;
  signalDuration: string;
  signalHasSymptoms: string;
  signalSymptoms: string;
  signalDescription: string;
  symptomsDetails?: string;
  nuisanceOrigin?: string;
  nuisanceOriginDescription?: string;
  nuisanceLevel?: string;
  industrialSource?: string;
  city?: string;
  cityCode?: string;
  postalCode?: string;
  countryCode?: string;
  locationHint?: string;
  groupName?: string;
  groupId?: string;
  declarationId?: string;
  photoUrl?: string;
  remarks?: string;
}

export interface WildfireReport {
  id: number;
  title: string;
  latitude: number;
  longitude: number;
  type: string;
  commune: string;
  dateText: string;
  date: string | null;
  url: string;
  status: string;
  fireState: string;
  postStatus: string;
  description: string;
  postModified: string;
}

// Types pour le suivi des avions (ADS-B)
export interface PlaneTrackPoint {
  time: number;
  lat: number;
  lon: number;
}

export interface PlaneTrack {
  /** Adresse ICAO 24 bits (hex) */
  id: string;
  /** Indicatif de vol (callsign), ex: "DAH1155" */
  callsign: string | null;
  /** Immatriculation, ex: "7T-VKA" */
  registration: string | null;
  /** Code type aéronef, ex: "B738" */
  type: string | null;
  /** Description du type, ex: "BOEING 737-800" */
  typeDesc: string | null;
  /** Catégorie d'émetteur ADS-B (A1..A7, B*) */
  category: string | null;
  points: PlaneTrackPoint[];
  lastPoint: PlaneTrackPoint;
  /** Cap/route en degrés (0 = nord) */
  trackDeg: number | null;
  /** Vitesse sol en nœuds */
  speedKnots: number | null;
  /** Altitude barométrique en pieds */
  altitudeFt: number | null;
  /** Taux de montée/descente (pieds/min) */
  verticalRate: number | null;
  /** Au sol ? */
  onGround: boolean;
  squawk: string | null;
}

// Aperçu Open Graph d'un article de presse lié à un commentaire (snapshot mis en
// cache côté API, alimenté depuis la modération). Tous les champs og_* peuvent être
// null si le site cible n'expose pas de métadonnées.
export interface ContextLink {
  url: string;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  og_site_name: string | null;
}

// Types pour les commentaires & signalements (API context)
export interface ContextComment {
  /** Identifiant unique de l'entrée (clé primaire côté API), null si absent */
  id: number | null;
  /** Auteur (texte libre, "anonymous" par défaut) */
  user: string;
  /** Texte du commentaire */
  comment: string;
  /** Type de contexte (fire/industrial/traffic/neighbourhood) ou null */
  contextType: string | null;
  /** Horodatage ISO 8601 (UTC) */
  datetime: string;
  /** Article de presse lié (aperçu), ou null */
  link: ContextLink | null;
  /** true si ce commentaire déclare l'événement comme terminé (clôture) */
  resolved: boolean;
}

// Un signalement géolocalisé = un fil de commentaires partageant le même id
export interface Signalement {
  /** Identifiant du fil (= capteur_id côté API) */
  id: string;
  lat: number;
  lon: number;
  /** Type du signalement d'origine */
  contextType: string | null;
  /** Commentaires du fil, du plus ancien au plus récent */
  comments: ContextComment[];
  /** true si l'événement a été déclaré terminé (au moins un commentaire de clôture) */
  resolved: boolean;
}

// Types pour le suivi des bateaux (AIS)
// Une position horodatée d'un navire (timestamp en millisecondes epoch)
export interface BoatTrackPoint {
  time: number;
  lat: number;
  lon: number;
}

// Trajectoire d'un navire sur la fenêtre de temps demandée à l'API.
// Les points sont triés par temps croissant ; le dernier est la position courante.
export interface BoatTrack {
  /** MMSI du navire (identifiant AIS, 9 chiffres) */
  id: string;
  /** Nom du navire si connu (diffusé par les messages AIS statiques) */
  name: string | null;
  /** Code AIS du type de navire (ITU-R M.1371), ex: 70-79 = cargo */
  shipType: number | null;
  points: BoatTrackPoint[];
  lastPoint: BoatTrackPoint;
  /** Cap sur le fond (COG) en degrés (0 = nord) : direction du déplacement */
  courseDeg: number | null;
  /**
   * Heading AIS (HDG) en degrés (0 = nord) : orientation réelle de la coque,
   * diffusée par le transpondeur. Sert à orienter le marqueur quand le navire
   * est à l'arrêt (à quai / au mouillage), où le COG n'a aucun sens.
   */
  headingDeg: number | null;
  /** Vitesse en nœuds, calculée sur les deux dernières positions */
  speedKnots: number | null;
  /** Classe AIS : "A" (gros navires) ou "B" (petites embarcations) */
  aisClass: string | null;
  /** Statut de navigation AIS (0 = en route, 1 = au mouillage, 5 = amarré...) */
  navStatus: number | null;
  /** Indicatif radio */
  callsign: string | null;
  /** Port de destination déclaré */
  destination: string | null;
  /** Numéro IMO */
  imo: number | null;
  /** Tirant d'eau maximal (mètres) */
  draughtM: number | null;
  /** Longueur hors tout (mètres) */
  lengthM: number | null;
  /** Largeur (mètres) */
  widthM: number | null;
  /**
   * Dimensions AIS mesurées depuis l'antenne GPS (mètres) : distance vers la
   * proue (A), la poupe (B), bâbord (C), tribord (D). L'antenne n'étant pas
   * au centre, elles servent à dessiner la coque à la vraie échelle et bien
   * ancrée sur la position. `null` si le navire ne les diffuse pas.
   */
  dimA: number | null;
  dimB: number | null;
  dimC: number | null;
  dimD: number | null;
}

// Types pour les services de données
export interface DataService {
  fetchData(params: DataFetchParams): Promise<MeasurementDevice[] | SignalAirReport[]>;
}

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface DataFetchParams {
  pollutant: string;
  timeStep: string;
  sources: string[];
  signalAirPeriod?: DateRange;
  mobileAirPeriod?: DateRange;
  /** Périodes par capteur (prioritaires sur mobileAirPeriod). */
  mobileAirPeriods?: Record<string, DateRange>;
  /**
   * Si true, ne vide que les routes des selectedSensors avant merge
   * (refetch partiel). Sinon clearRoutes() global avant chargement.
   */
  mobileAirPartialReplace?: boolean;
  selectedSensors?: string[];
  signalAirSelectedTypes?: string[];
}

// Types pour les marqueurs
export interface MarkerConfig {
  source: string;
  pollutant: string;
  value: number;
  thresholds: Pollutant["thresholds"];
}

// Types spécifiques pour AtmoRef
export interface AtmoRefStation {
  id_station: string;
  nom_station: string;
  departement_id: string;
  adresse: string;
  latitude: number;
  longitude: number;
  en_service: boolean;
  date_debut_mesure: string;
  date_fin_mesure: string | null;
  /**
   * Identifiant site microspot (`location_id`) quand la station héberge
   * des microcapteurs en co-location QAQC. Absent / null si non renseigné.
   */
  id_site?: string | number | null;
  variables: Record<
    string,
    {
      label: string;
      code_iso: string;
      date_fin: string | null;
      date_debut: string;
      en_service: boolean;
    }
  >;
}

export interface AtmoRefStationsResponse {
  stations: AtmoRefStation[];
}

export interface AtmoRefMeasure {
  date_debut: string;
  valeur: number;
  unite: string;
  nom_station: string;
  id_station: string;
  label_polluant: string;
  polluant_id: string;
  lon: number;
  lat: number;
  validation: string;
  temporalite: string;
}

export interface AtmoRefMeasuresResponse {
  mesures: AtmoRefMeasure[];
}

// Mapping des codes de polluants AtmoRef vers nos codes
export const ATMOREF_POLLUTANT_MAPPING: Record<string, string> = {
  "01": "so2", // SO2
  "02": "no", // NO (pas encore dans nos polluants)
  "03": "no2", // NO2
  "08": "o3", // O3
  "12": "nox", // NOx (pas encore dans nos polluants)
  "24": "pm10", // PM10
  "39": "pm25", // PM2.5
  "68": "pm1", // PM1
};

// Mapping des variables AtmoMicro vers nos codes de polluants
export const ATMOMICRO_POLLUTANT_MAPPING: Record<string, string> = {
  "PM2.5": "pm25",
  PM10: "pm10",
  PM1: "pm1",
  NO2: "no2",
  O3: "o3",
  SO2: "so2",
};

// Types pour le side panel et les données historiques
export interface HistoricalDataPoint {
  timestamp: string;
  value: number | null; // null pour les valeurs aberrantes (ex: -9999 de l'API modélisation)
  unit: string;
  // Propriétés pour les données corrigées (AtmoMicro)
  corrected_value?: number; // Valeur corrigée si disponible
  raw_value?: number; // Valeur brute originale
  has_correction?: boolean; // Indique si une correction a été appliquée
  /** Valeur après correction N1 — include=corrections_detail (microspot, auth). */
  n1_value?: number;
  is_n1_applied?: boolean;
  is_n2_applied?: boolean;
}

/** Intervalle de présence d'un capteur AtmoMicro sur un site. */
export interface DeviceLocationInterval {
  start: string; // ISO 8601
  end: string; // ISO 8601
}

/**
 * Historique des sites d'un microcapteur (plusieurs location_id dans le temps).
 * Dérivé des observations ; enrichi via /lists/locations quand l'id y figure.
 */
export interface DeviceLocationStay {
  locationId: string;
  /** Libellé affiché (nom catalogue, sinon fallback Site A/B). */
  label: string;
  lat: number;
  lon: number;
  intervals: DeviceLocationInterval[];
  isCurrent: boolean;
  influence?: string | null;
  typology?: string | null;
  /** true si enrichi depuis /lists/locations */
  fromCatalog?: boolean;
  /** Nom brut API (ex. auto created for device …) */
  rawName?: string | null;
  /** true si `label` est un repli généré (Site A, Site B…), à remplacer par une adresse. */
  labelIsFallback?: boolean;
  /** true si `label` est une adresse BAN (géocodage inverse). */
  labelIsAddress?: boolean;
}

/**
 * Demande de recentrage de la carte depuis l'historique des sites d'un capteur.
 * `stay` permet à la carte de poser un repère sur un ancien emplacement.
 */
export interface CenterLocationRequest {
  latitude: number;
  longitude: number;
  stay?: DeviceLocationStay;
}

export interface StationVariable {
  label: string;
  code_iso: string;
  en_service: boolean;
}

export interface StationInfo {
  id: string;
  name: string;
  address: string;
  departmentId: string;
  source: string;
  variables: Record<string, StationVariable>;
  sensorModel?: string; // Modèle du capteur (pour AtmoMicro)
  lastSeenSec?: number; // Dernière émission en secondes (pour NebuleAir uniquement)
}

export interface ChartControls {
  selectedPollutants: string[];
  timeRange: {
    type: "preset" | "custom";
    preset?: "3h" | "24h" | "7d" | "30d";
    custom?: {
      startDate: string;
      endDate: string;
      startTime?: string;
      endTime?: string;
    };
  };
  timeStep: string;
}

export interface SidePanelState {
  isOpen: boolean;
  selectedStation: StationInfo | null;
  chartControls: ChartControls;
  historicalData: Record<string, HistoricalDataPoint[]>;
  loading: boolean;
  error: string | null;
  infoMessage?: string | null;
}

// Types pour le mode comparaison
export interface ComparisonState {
  isComparisonMode: boolean;
  comparedStations: StationInfo[];
  comparisonData: Record<string, Record<string, HistoricalDataPoint[]>>;
  selectedPollutant: string;
  timeRange: {
    type: "preset" | "custom";
    preset?: "3h" | "24h" | "7d" | "30d";
    custom?: {
      startDate: string;
      endDate: string;
      startTime?: string;
      endTime?: string;
    };
  };
  timeStep: string;
  loading: boolean;
  error: string | null;
}

// Types spécifiques pour AtmoMicro
export interface AtmoMicroSite {
  id_site: number;
  nom_site: string;
  type_site: string;
  influence: string;
  lon: number;
  lat: number;
  code_station_commun: string | null;
  date_debut_site: string;
  date_fin_site: string;
  alti_mer: number | null;
  alti_sol: number | null;
  id_campagne: number;
  nom_campagne: string;
  id_capteur: number;
  marque_capteur: string;
  modele_capteur: string;
  variables: string;
}

export interface AtmoMicroMeasure {
  id_site: number;
  nom_site: string;
  variable: string;
  time: string;
  lat: number;
  lon: number;
  id_pas_de_temps: number;
  pas_de_temps: number;
  valeur: number | null; // Valeur corrigée (null hors agrégation horaire)
  valeur_ref: number | null; // Meilleure valeur : corrigée si disponible, sinon brute
  valeur_brute?: number; // Valeur brute (absente si valeur_brute=false dans la requête)
  marque_capteur: string;
  modele_capteur: string;
  coef_corr: number | null; // Coefficient de correction
  biais_corr: number | null; // Biais de correction
  unite: string;
  code_etat: string;
}

// =====================================================
// Types spécifiques pour l'API microspot (nouvelle API microcapteurs)
//
// Cette API remplace https://api.atmosud.org/observations/capteurs. Elle lit
// directement la base du prestataire, là où l'ancienne passait par une base
// intermédiaire — d'où des identifiants sans correspondance avec `id_site`,
// qui n'était qu'un auto-incrément de cette base intermédiaire.
//
// Le modèle est le CAPTEUR (`id`), pas le site : un capteur déménage, un site
// non. Le site est en colonne (`location_id`), et peut être absent.
// =====================================================

/** Une variable mesurée par un capteur, telle que listée par /lists/devices. */
export interface MicrospotDeviceVariable {
  variable_iso_code: string; // "24" = PM10, "39" = PM2.5, "68" = PM1, "03" = NO2, "08" = O3, "01" = SO2
  variable_name: string;
  /**
   * Cadence de CETTE variable, en secondes. Renseignée sur une minorité de
   * couples (capteur, variable) — préférer le `scan_interval` des observations
   * (include=metadata), qui est la cadence du capteur et toujours renseignée.
   */
  scan_interval: number | null;
}

/** Un capteur diffusé, tel que renvoyé par /lists/devices. */
export interface MicrospotDevice {
  id: string; // uid public du capteur — l'identifiant à utiliser
  internal_id: number; // clé primaire interne, non exposée à l'UI
  name: string | null; // null sur les capteurs installés sur un site nommé
  brand: string | null;
  model: string | null;
  variables: MicrospotDeviceVariable[];
  actual_location: string | null;
  /**
   * null quand la position courante du capteur relève d'une campagne non
   * diffusable : le capteur reste listé, sans localisation. Sa donnée demeure
   * interrogeable sur /observations pour les périodes où il était sur une
   * campagne diffusable.
   */
  location_id: string | null;
  lat: number | null;
  lon: number | null;
  alt: number | null;
  last_measure?: string; // uniquement avec last_measure=true
}

export interface MicrospotCampaign {
  campaign_id: number;
  campaign_name: string;
  start_date: string | null;
  end_date: string | null;
}

/** Un site de mesure, tel que renvoyé par /lists/locations. */
export interface MicrospotLocation {
  id: string;
  name: string;
  typology: string | null;
  influence: string | null;
  lat: number;
  lon: number;
  alt: number | null;
  start_date: string | null;
  end_date: string | null;
  campaigns: MicrospotCampaign[];
}

/** Une mesure, telle que renvoyée par /observations et /observations/latest. */
export interface MicrospotObservation {
  id: string; // le capteur
  name: string | null;
  location_id: string | null;
  location_name: string | null;
  variable_iso_code: string;
  variable_name: string;
  time: string; // ISO 8601 UTC, avec décalage explicite (+00:00)
  lat: number;
  lon: number;
  /** Valeur corrigée (N2), null quand aucune correction N2 ne s'applique. */
  value: number | null;
  /** Meilleure valeur disponible : corrigée sinon brute. Jamais nulle quand une mesure existe. */
  value_ref: number | null;
  /** Valeur brute — uniquement avec include=raw_value. */
  value_raw?: number | null;
  /** Valeur après correction N1 — uniquement avec include=corrections_detail. */
  value_n1?: number | null;
  /** True si la correction N1 a été appliquée — include=corrections_detail. */
  is_n1_applied?: boolean;
  /** True si la correction N2 a été appliquée — include=corrections_detail. */
  is_n2_applied?: boolean;
  unit: string;
  /** Cadence du capteur en secondes — uniquement avec include=metadata. */
  scan_interval?: number | null;
  brand?: string; // include=device_model
  model?: string; // include=device_model
  manually_validated?: boolean; // include=manually_validated
  /** Code d'état — uniquement avec invalid=true + Bearer Keycloak. */
  status_code?: string | null;
}

/** Une étude, telle que renvoyée par /lists/studies (Bearer requis). */
export interface MicrospotStudy {
  id: number;
  name: string;
  campaign?: number | string | null;
  start_date: string | null;
  end_date: string | null;
}

/** Période d'un capteur sur une campagne (/lists/campaigns?list_devices=true). */
export interface MicrospotCampaignDevice {
  id: string;
  start_date: string | null;
  /** null tant qu'au moins un datastream du couple capteur × campagne est ouvert. */
  end_date: string | null;
}

/** Une campagne, telle que renvoyée par /lists/campaigns?list_devices=true. */
export interface MicrospotCampaignListItem {
  id: number;
  name: string;
  start_date: string | null;
  end_date: string | null;
  /** Présent seulement avec un Bearer Keycloak valide. */
  study_id?: number | null;
  devices?: MicrospotCampaignDevice[];
}

/**
 * Entrée de /lists/devices?locations_history=true → locations_history[].
 * Contrairement à /lists/locations, couvre aussi les sites « auto created for
 * device … » des capteurs citoyens. Pas de location_id ; lat/lon en chaînes ;
 * `campaign` est un nom ; `location` null = période sans site déclaré.
 */
export interface MicrospotDeviceLocationHistoryEntry {
  study: string | null;
  campaign: string | null;
  location: string | null;
  lat: string | number | null;
  lon: string | number | null;
  start_date: string | null;
  end_date: string | null;
}

export interface MicrospotDeviceWithLocationHistory {
  id: string;
  internal_id?: number | null;
  name: string | null;
  brand?: string | null;
  model?: string | null;
  locations_history?: MicrospotDeviceLocationHistoryEntry[] | null;
}

/** Référentiel des codes d'état (/lists/observations/status_code, Bearer requis). */
export interface MicrospotStatusCode {
  id: string;
  label: string | null;
  description: string | null;
}

/**
 * Contrat commun aux deux implémentations AtmoMicro (ancienne API et microspot).
 *
 * Permet aux appelants de transtyper vers une interface plutôt que vers une
 * classe concrète, et rend visible au compilateur `isMeasuresUnavailableIncident`,
 * aujourd'hui appelée par duck-typing dans useAirQualityData.
 */
export interface AtmoMicroLikeService {
  fetchData(params: DataFetchParams): Promise<MeasurementDevice[]>;

  fetchSiteVariables(siteId: string): Promise<{
    variables: Record<string, StationVariable>;
    sensorModel?: string;
  }>;

  fetchSensorTimeStep(
    siteId: string,
    pollutant: string
  ): Promise<number | null>;

  fetchSiteCoordinates(
    siteId: string
  ): Promise<{ latitude: number; longitude: number } | null>;

  fetchHistoricalData(params: {
    siteId: string;
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
  }): Promise<HistoricalDataPoint[]>;

  /**
   * Sites successifs d'un capteur (multi location_id). Optionnel : l'ancienne
   * API AtmoMicro n'a pas d'équivalent et peut renvoyer [].
   */
  fetchDeviceLocationHistory?(params: {
    deviceId: string;
    startDate?: string;
    endDate?: string;
  }): Promise<DeviceLocationStay[]>;

  fetchTemporalData(params: {
    pollutant: string;
    timeStep: string;
    startDate: string;
    endDate: string;
    sites?: string[];
  }): Promise<TemporalDataPoint[]>;

  isMeasuresUnavailableIncident(): boolean;
}

// Types pour le clustering
export interface ClusterConfig {
  enabled: boolean;
  maxClusterRadius: number;
  spiderfyOnMaxZoom: boolean;
  showCoverageOnHover: boolean;
  zoomToBoundsOnClick: boolean;
  animate: boolean;
  animateAddingMarkers: boolean;
}

// Types pour le spiderfier indépendant
export interface SpiderfyConfig {
  enabled: boolean;
  autoSpiderfy: boolean;
  autoSpiderfyZoomThreshold: number;
}

// Types pour les statistiques
export interface MapStatistics {
  totalDevices: number;
  totalReports: number;
  devicesBySource: Record<string, number>;
  reportsByType: Record<string, number>;
  qualityLevels: Record<string, number>;
  averageValue: number;
  minValue: number;
  maxValue: number;
  activeDevices: number;
  inactiveDevices: number;
}

// Types pour les contrôles de clustering
export interface ClusterControlProps {
  config: ClusterConfig;
  onConfigChange: (config: ClusterConfig) => void;
}

// Types pour les contrôles de statistiques
export interface StatisticsControlProps {
  statistics: MapStatistics;
  isVisible: boolean;
  onToggleVisibility: () => void;
}

// Types pour la visualisation temporelle
export interface TemporalVisualizationState {
  isActive: boolean;
  startDate: string;
  endDate: string;
  currentDate: string;
  isPlaying: boolean;
  playbackSpeed: number; // 1x, 2x, 4x, 8x
  timeStep: string; // Pas de temps pour la navigation
  data: TemporalDataPoint[];
  loading: boolean;
  error: string | null;
  /** Signalements SignalAir chargés pour la période historique (traitement à part) */
  historicalSignalAirReports: SignalAirReport[];
}

export interface TemporalDataPoint {
  timestamp: string;
  devices: MeasurementDevice[];
  // Métadonnées pour l'optimisation
  deviceCount: number;
  averageValue: number;
  qualityLevels: Record<string, number>;
}

export interface TemporalControls {
  startDate: string;
  endDate: string;
  currentDate: string;
  isPlaying: boolean;
  playbackSpeed: number;
  timeStep: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onCurrentDateChange: (date: string) => void;
  onPlayPause: () => void;
  onSpeedChange: (speed: number) => void;
  onTimeStepChange: (timeStep: string) => void;
  onReset: () => void;
}

// Types pour les contrôles de mode historique
export interface HistoricalModeButtonProps {
  isActive: boolean;
  onToggle: () => void;
  /** Désactive le bouton (ex. pas de temps Scan ou ≤2 min) */
  disabled?: boolean;
}

export interface HistoricalControlPanelProps {
  isVisible: boolean;
  onToggleHistoricalMode?: () => void;
  state: TemporalVisualizationState;
  controls: TemporalControls;
}

export interface DateRangeSelectorProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  maxDateRange: number; // Limite en jours (ex: 365)
  disabled?: boolean;
}

// Types spécifiques pour NebuleAir
export interface NebuleAirSensor {
  sensorId: string;
  time: string;
  timeUTC: string;
  COV: string;
  NOISE?: string;
  PM1: string;
  PM25: string;
  PM10: string;
  NO2?: string;
  NOISE_qh?: string;
  PM1_qh: string;
  PM25_qh: string;
  PM10_qh: string;
  NO2_qh?: string;
  NOISE_h?: string;
  PM1_h: string;
  PM25_h: string;
  PM10_h: string;
  NO2_h?: string;
  PM1_d: string | null;
  PM25_d: string | null;
  PM10_d: string | null;
  NO2_d?: string | null;
  NOISE_d?: string | null;
  TEMP: string;
  HUM: string;
  latitude: string;
  longitude: string;
  wifi_signal: string;
  AtmoSud: boolean;
  last_seen_sec: number;
  connected: boolean;
  displayMap: boolean;
  check_token: boolean;
  room: string | null;
  etage: string | null;
}

export interface NebuleAirMetadataResponse {
  sensors: NebuleAirSensor[];
}

export interface NebuleAirDataResponse {
  data: NebuleAirSensor[];
}

// Mapping des polluants NebuleAir vers nos codes
export const NEBULEAIR_POLLUTANT_MAPPING: Record<string, string> = {
  PM1: "pm1",
  PM25: "pm25",
  PM10: "pm10",
  NO2: "no2",
  NOISE: "bruit",
  // Note: NebuleAir fournit les particules fines (PM1, PM2.5, PM10), le dioxyde d'azote (NO2) et le bruit (NOISE)
  // Les autres polluants (O3, SO2) ne sont pas disponibles
};

// Mapping des pas de temps NebuleAir vers nos codes
export const NEBULEAIR_TIMESTEP_MAPPING: Record<string, string> = {
  instantane: "", // Pas de suffixe pour les valeurs instantanées (2min)
  deuxMin: "", // Pas de suffixe pour les valeurs 2min
  quartHeure: "_qh", // Quart-horaire
  heure: "_h", // Horaire
  jour: "_d", // Journalier
};

// Types spécifiques pour MobileAir
export interface MobileAirSensor {
  sensorId: string;
  sensorToken: string;
  time: string;
  timeUTC: string;
  COV: string | null;
  PM1: string | null;
  PM25: string | null;
  PM10: string | null;
  TEMP: string | null;
  HUM: string | null;
  latitude: string;
  longitude: string;
  wifi_signal: string | null;
  last_seen_sec: number;
  connected: boolean;
  displayMap: boolean;
}

export interface MobileAirMetadataResponse {
  sensors: MobileAirSensor[];
}

/** Mode de mobilité MobileAir (app Cyan Sensor). 4 = mesure fixe. */
export type MobileAirMovingMode = 0 | 1 | 2 | 3 | 4;

export interface MobileAirDataPoint {
  time: string;
  sensorId: string;
  sessionId: number;
  sat: number | null;
  PM1: number;
  PM25: number;
  PM10: number;
  TEMP?: number | null;
  HUM?: number | null;
  lat: number;
  lon: number;
  acc?: number | null;
  moving?: MobileAirMovingMode | null;
}

export interface MobileAirDataResponse {
  data: MobileAirDataPoint[];
}

// Type pour représenter un parcours MobileAir (session)
export interface MobileAirRoute {
  sessionId: number;
  sensorId: string;
  points: MobileAirDataPoint[];
  pollutant: string;
  averageValue: number;
  maxValue: number;
  minValue: number;
  startTime: string;
  endTime: string;
  duration: number; // en minutes
  /** Mode du relevé (consensus / 1er point). 4 = mesure fixe. */
  moving?: MobileAirMovingMode | null;
}

/** Types de signalement get_context */
export type MobileAirContextType =
  | 'fire'
  | 'industrial'
  | 'traffic'
  | 'neighbourhood'
  | 'works'
  | 'cleaning'
  | 'cooking'
  | 'meeting'
  | 'fault'
  | 'other';

export interface MobileAirContextPhoto {
  url: string;
  width?: number;
  height?: number;
  bytes?: number;
}

export interface MobileAirContextRaw {
  id: number | string;
  datetime_start: string;
  datetime_stop: string;
  context_type: MobileAirContextType | string;
  user?: string;
  comments?: string;
  resolved?: boolean;
  photos?: MobileAirContextPhoto[];
}

/** Signalement apparié à un point dataMobileAir (écart ≤ 2 min). */
export interface MobileAirMatchedReport {
  id: string;
  sensorId: string;
  sessionId: number;
  contextType: MobileAirContextType | string;
  comments: string;
  datetimeStart: string;
  datetimeStop: string;
  photos: MobileAirContextPhoto[];
  matchedPoint: MobileAirDataPoint;
  timeDeltaMs: number;
}

/** Capteur live (liveMobileAir) — dernière mesure sans trajet complet. */
export interface MobileAirLiveSensor {
  id: number;
  sensorId: string;
  sensorToken: string;
  lastSeen: string;
  lastSeenSec: number;
  fixed: boolean | null;
  sessionId: number;
  moving?: MobileAirMovingMode | null;
  points: MobileAirDataPoint[];
}

// Mapping des polluants MobileAir vers nos codes
export const MOBILEAIR_POLLUTANT_MAPPING: Record<string, string> = {
  PM1: "pm1",
  PM25: "pm25",
  PM10: "pm10",
  // Note: MobileAir ne mesure que les particules fines (PM1, PM2.5, PM10)
  // Les autres polluants (NO2, O3, SO2) ne sont pas disponibles
};

// Mapping des pas de temps MobileAir vers les paramètres d'API
export const MOBILEAIR_TIMESTEP_MAPPING: Record<string, string> = {
  instantane: "-18d", // 18 jours pour avoir assez de données
  deuxMin: "-18d", // 18 jours pour avoir assez de données
  quartHeure: "-18d", // 18 jours pour avoir assez de données
  heure: "-18d", // 18 jours pour avoir assez de données
  jour: "-18d", // 18 jours pour avoir assez de données
};

// Types spécifiques pour Sensor Community
export interface SensorCommunityDataPoint {
  sampling_rate: number | null;
  sensordatavalues: Array<{
    value: string;
    id: number;
    value_type: string;
  }>;
  location: {
    latitude: string;
    exact_location: number;
    longitude: string;
    id: number;
    indoor: number;
    country: string;
    altitude: string;
  };
  timestamp: string;
  id: number;
  sensor: {
    pin: string;
    sensor_type: {
      manufacturer: string;
      id: number;
      name: string;
    };
    id: number;
  };
}

export interface SensorCommunityResponse {
  data: SensorCommunityDataPoint[];
}

// Mapping des polluants Sensor Community vers nos codes
export const SENSORCOMMUNITY_POLLUTANT_MAPPING: Record<string, string> = {
  P0: "pm1", // PM1 (particules fines < 1µm)
  P1: "pm10", // PM10 (particules fines < 10µm)
  P2: "pm25", // PM2.5 (particules fines < 2.5µm)
};

// Mapping inverse pour construire les requêtes
export const SENSORCOMMUNITY_POLLUTANT_REVERSE_MAPPING: Record<string, string> =
  {
    pm1: "P0",
    pm10: "P1",
    pm25: "P2",
  };

// Mapping des pas de temps Sensor Community vers les paramètres d'API
export const SENSORCOMMUNITY_TIMESTEP_MAPPING: Record<string, string> = {
  instantane: "1min",
  deuxMin: "2min",
  quartHeure: "15min",
  heure: "1h",
  jour: "1d",
};
