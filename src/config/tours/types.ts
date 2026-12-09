export type TourId = "historical_mode" | "app_overview";

export interface TourCompletionRecord {
  completedAt: string;
  skipped: boolean;
}

export type ToursCompletedMap = Partial<Record<TourId, TourCompletionRecord>>;

/**
 * Suffixe `-v4` : la v4 refond l'interface (rail, TimeBar), les tutoriels
 * repartent de zéro pour tout le monde, y compris ceux qui avaient vu ou
 * fermé les tutoriels de la v3.
 */
export const TOUR_STORAGE_KEY = "openairmap-tours-completed-v4";

/**
 * Clé écrite par la v3 (Vite) : sa présence signale un ancien visiteur.
 * Ne plus jamais l'écrire, elle ne sert qu'à cette détection.
 */
export const LEGACY_V3_TOUR_STORAGE_KEY = "openairmap-tours-completed";

export const TOUR_SELECTORS = {
  mapTimebar: '[data-tour="map-timebar"]',
  mapTimebarPeriod: '[data-tour="map-timebar-period"]',
  mapTimebarPlay: '[data-tour="map-timebar-play"]',
  historicalToggle: '[data-tour="historical-toggle"]',
  historicalDatePanel: '[data-tour="historical-date-panel"]',
  historicalDateRange: '[data-tour="historical-date-range"]',
  historicalLoadData: '[data-tour="historical-load-data"]',
  historicalPlayback: '[data-tour="historical-playback"]',
  globalPollutant: '[data-tour="global-pollutant"]',
  globalSources: '[data-tour="global-sources"]',
  globalTimeStep: '[data-tour="global-timestep"]',
  globalSearch: '[data-tour="global-search"]',
  globalLegend: '[data-tour="global-legend"]',
} as const;

export const HISTORICAL_TOUR_STEP = {
  timebar: 0,
  playback: 1,
  period: 2,
} as const;

export type HistoricalTourStepIndex =
  (typeof HISTORICAL_TOUR_STEP)[keyof typeof HISTORICAL_TOUR_STEP];

export const APP_OVERVIEW_TOUR_STEP = {
  welcome: 0,
  pollutant: 1,
  sources: 2,
  timeStep: 3,
  search: 4,
  legend: 5,
} as const;

export type AppOverviewTourStepIndex =
  (typeof APP_OVERVIEW_TOUR_STEP)[keyof typeof APP_OVERVIEW_TOUR_STEP];
