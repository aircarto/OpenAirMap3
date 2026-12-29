import {
  getDefaultPollutant,
  getSupportedPollutantsForTimeStep,
  isPollutantSupportedForTimeStep,
  pollutants,
} from "../constants/pollutants";
import { getDefaultSources, sources } from "../constants/sources";
import { pasDeTemps } from "../constants/timeSteps";

export interface AppUrlParams {
  lat: number;
  lng: number;
  zoom: number;
  pollutant: string;
  timeStep: string;
  sources: string[];
  /** Borne basse plage TimeBar (YYYY-MM-DD), null = pas de plage custom. */
  from: string | null;
  /** Borne haute plage TimeBar (YYYY-MM-DD). */
  to: string | null;
  /** Instant courant optionnel (YYYY-MM-DD ou YYYY-MM-DDTHH:mm). */
  at: string | null;
  /** Microcapteurs muets affichés ; null = l'URL n'en dit rien. */
  showSilentSensors: boolean | null;
}

export interface AppUrlDefaults extends AppUrlParams {}

export interface SerializeAppUrlOptions {
  defaults: AppUrlDefaults;
  /** Inclure lat/lng/zoom même s'ils correspondent aux défauts (après interaction carte) */
  includeMapView?: boolean;
}

const COORD_EPSILON = 1e-5;
const MIN_ZOOM = 1;
const MAX_ZOOM = 18;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const getDefaultTimeStep = (): string => {
  const defaultTimeStep = Object.entries(pasDeTemps).find(
    ([, timeStep]) => timeStep.activated
  );
  return defaultTimeStep ? defaultTimeStep[0] : "heure";
};

export const buildAppUrlDefaults = (mapDefaults: {
  mapCenter: [number, number];
  mapZoom: number;
}): AppUrlDefaults => ({
  lat: mapDefaults.mapCenter[0],
  lng: mapDefaults.mapCenter[1],
  zoom: mapDefaults.mapZoom,
  pollutant: getDefaultPollutant(),
  timeStep: getDefaultTimeStep(),
  sources: getDefaultSources(),
  from: null,
  to: null,
  at: null,
  showSilentSensors: null,
});

const getAllValidSourceCodes = (): string[] => {
  const codes: string[] = [];

  Object.entries(sources).forEach(([key, source]) => {
    if (!source.isGroup) {
      codes.push(key);
    }
    if (source.subSources) {
      Object.keys(source.subSources).forEach((subKey) => {
        codes.push(`${key}.${subKey}`);
      });
    }
  });

  return codes;
};

const VALID_SOURCE_CODES = new Set(getAllValidSourceCodes());
const VALID_POLLUTANTS = new Set(Object.keys(pollutants));
const VALID_TIME_STEPS = new Set(Object.keys(pasDeTemps));

const parseFloatParam = (value: string | null): number | null => {
  if (value === null || value.trim() === "") {
    return null;
  }
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseIntParam = (value: string | null): number | null => {
  if (value === null || value.trim() === "") {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseDateOnlyParam = (value: string | null): string | null => {
  if (!value || !DATE_ONLY_RE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return value;
};

const parseAtParam = (value: string | null): string | null => {
  if (!value) return null;
  if (DATE_ONLY_RE.test(value)) return parseDateOnlyParam(value);
  if (!DATE_TIME_RE.test(value)) return null;
  const [datePart, timePart] = value.split("T");
  if (!parseDateOnlyParam(datePart)) return null;
  const [hh, mm] = timePart.split(":").map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return value;
};

const parseSourcesParam = (value: string | null, fallback: string[]): string[] => {
  if (value === null || value.trim() === "") {
    return fallback;
  }

  const parsedSources = value
    .split(",")
    .map((source) => source.trim())
    .filter((source) => source.length > 0 && VALID_SOURCE_CODES.has(source));

  return parsedSources.length > 0 ? parsedSources : fallback;
};

/** Paramètres qui décrivent une configuration de carte, hors `silentSensors`. */
const CONFIG_PARAM_NAMES = [
  "lat",
  "lng",
  "zoom",
  "pollutant",
  "timeStep",
  "sources",
  "from",
  "to",
  "at",
];

/**
 * `silentSensors` n'est écrit que s'il vaut 1. Son absence dans un lien qui
 * décrit une configuration signifie donc « masqués » : sans cela, la préférence
 * enregistrée du destinataire changerait la carte partagée. Sur une URL nue (ou
 * avec des paramètres étrangers, comme `utm_*`), rien n'est imposé.
 */
const parseSilentSensorsParam = (params: URLSearchParams): boolean | null => {
  const value = params.get("silentSensors");
  if (value === "1") return true;
  if (value === "0") return false;
  return CONFIG_PARAM_NAMES.some((name) => params.has(name)) ? false : null;
};

const resolvePollutantForTimeStep = (
  pollutant: string,
  timeStep: string,
  fallbackPollutant: string
): string => {
  if (isPollutantSupportedForTimeStep(pollutant, timeStep)) {
    return pollutant;
  }

  const supportedPollutants = getSupportedPollutantsForTimeStep(timeStep);
  if (supportedPollutants.includes(fallbackPollutant)) {
    return fallbackPollutant;
  }

  return supportedPollutants[0] ?? fallbackPollutant;
};

const roundCoordinate = (value: number): number =>
  Math.round(value * 100000) / 100000;

const arraysEqual = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

export const parseAppUrlParams = (
  search: string,
  defaults: AppUrlDefaults
): AppUrlParams => {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search
  );

  const latParam = parseFloatParam(params.get("lat"));
  const lngParam = parseFloatParam(params.get("lng"));
  const zoomParam = parseIntParam(params.get("zoom"));

  const lat =
    latParam !== null && latParam >= -90 && latParam <= 90
      ? latParam
      : defaults.lat;
  const lng =
    lngParam !== null && lngParam >= -180 && lngParam <= 180
      ? lngParam
      : defaults.lng;
  const zoom =
    zoomParam !== null && zoomParam >= MIN_ZOOM && zoomParam <= MAX_ZOOM
      ? zoomParam
      : defaults.zoom;

  const pollutantParam = params.get("pollutant");
  const pollutant =
    pollutantParam && VALID_POLLUTANTS.has(pollutantParam)
      ? pollutantParam
      : defaults.pollutant;

  const timeStepParam = params.get("timeStep");
  const timeStep =
    timeStepParam && VALID_TIME_STEPS.has(timeStepParam)
      ? timeStepParam
      : defaults.timeStep;

  const parsedSources = parseSourcesParam(params.get("sources"), defaults.sources);

  const from = parseDateOnlyParam(params.get("from"));
  const to = parseDateOnlyParam(params.get("to"));
  const at = parseAtParam(params.get("at"));

  // Plage valide seulement si from et to sont présents et ordonnés.
  const rangeValid = Boolean(from && to && from <= to);

  return {
    lat,
    lng,
    zoom,
    pollutant: resolvePollutantForTimeStep(
      pollutant,
      timeStep,
      defaults.pollutant
    ),
    timeStep,
    sources: parsedSources,
    from: rangeValid ? from : null,
    to: rangeValid ? to : null,
    at: at ?? null,
    showSilentSensors: parseSilentSensorsParam(params),
  };
};

export const serializeAppUrlParams = (
  state: AppUrlParams,
  options: SerializeAppUrlOptions
): string => {
  const { defaults, includeMapView = false } = options;
  const params = new URLSearchParams();

  const shouldIncludeMapView =
    includeMapView ||
    Math.abs(state.lat - defaults.lat) > COORD_EPSILON ||
    Math.abs(state.lng - defaults.lng) > COORD_EPSILON ||
    state.zoom !== defaults.zoom;

  if (shouldIncludeMapView) {
    params.set("lat", roundCoordinate(state.lat).toString());
    params.set("lng", roundCoordinate(state.lng).toString());
    params.set("zoom", state.zoom.toString());
  }

  if (state.pollutant !== defaults.pollutant) {
    params.set("pollutant", state.pollutant);
  }

  if (state.timeStep !== defaults.timeStep) {
    params.set("timeStep", state.timeStep);
  }

  if (!arraysEqual(state.sources, defaults.sources)) {
    params.set("sources", state.sources.join(","));
  }

  if (state.from && state.to) {
    params.set("from", state.from);
    params.set("to", state.to);
  }

  if (state.at) {
    params.set("at", state.at);
  }

  if (state.showSilentSensors) {
    params.set("silentSensors", "1");
  }

  const query = params.toString();
  return query ? `?${query}` : "";
};

export const areAppUrlParamsEqual = (
  a: AppUrlParams,
  b: AppUrlParams
): boolean =>
  Math.abs(a.lat - b.lat) <= COORD_EPSILON &&
  Math.abs(a.lng - b.lng) <= COORD_EPSILON &&
  a.zoom === b.zoom &&
  a.pollutant === b.pollutant &&
  a.timeStep === b.timeStep &&
  arraysEqual(a.sources, b.sources) &&
  a.from === b.from &&
  a.to === b.to &&
  a.at === b.at &&
  a.showSilentSensors === b.showSilentSensors;

export const buildAppUrl = (
  state: AppUrlParams,
  options: SerializeAppUrlOptions
): string => `${window.location.pathname}${serializeAppUrlParams(state, options)}`;
