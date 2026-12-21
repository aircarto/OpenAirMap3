import { MOBILEAIR_POLLUTANT_MAPPING } from "../types";

/** Polluants mesurés par MobileAir : les particules seulement. */
export const MOBILEAIR_POLLUTANTS: string[] = Object.values(
  MOBILEAIR_POLLUTANT_MAPPING
);

/** Polluant affiché à la place d'un polluant que MobileAir ne mesure pas. */
export const MOBILEAIR_FALLBACK_POLLUTANT = "pm25";

export const isMeasuredByMobileAir = (pollutantCode: string): boolean =>
  MOBILEAIR_POLLUTANTS.includes(pollutantCode);

/**
 * Polluant à utiliser pour les données MobileAir : celui de la carte s'il est
 * mesuré, PM2.5 sinon. Un trajet reste ainsi visible quand la carte affiche
 * NO₂ ou O₃, au lieu de disparaître sans explication.
 */
export const getMobileAirPollutant = (pollutantCode: string): string =>
  isMeasuredByMobileAir(pollutantCode)
    ? pollutantCode
    : MOBILEAIR_FALLBACK_POLLUTANT;
