import { MOBILEAIR_POLLUTANT_MAPPING, type MobileAirDataPoint } from "../types";

/** Champ d'un point MobileAir qui porte la valeur d'un polluant. */
export type MobileAirField = keyof typeof MOBILEAIR_POLLUTANT_MAPPING;

const FIELD_BY_POLLUTANT = new Map<string, MobileAirField>(
  (Object.keys(MOBILEAIR_POLLUTANT_MAPPING) as MobileAirField[]).map(
    (field) => [MOBILEAIR_POLLUTANT_MAPPING[field], field]
  )
);

/** Polluants mesurés par MobileAir : les particules seulement. */
export const MOBILEAIR_POLLUTANTS: string[] = [...FIELD_BY_POLLUTANT.keys()];

/** Polluant affiché à la place d'un polluant que MobileAir ne mesure pas. */
export const MOBILEAIR_FALLBACK_POLLUTANT = "pm25";

export const isMeasuredByMobileAir = (pollutantCode: string): boolean =>
  FIELD_BY_POLLUTANT.has(pollutantCode);

/**
 * Polluant à utiliser pour les données MobileAir : celui de la carte s'il est
 * mesuré, PM2.5 sinon. Un trajet reste ainsi visible quand la carte affiche
 * NO₂ ou O₃, au lieu de disparaître sans explication.
 */
export const getMobileAirPollutant = (pollutantCode: string): string =>
  isMeasuredByMobileAir(pollutantCode)
    ? pollutantCode
    : MOBILEAIR_FALLBACK_POLLUTANT;

/**
 * Champ de l'API qui porte ce polluant, ou null s'il n'est pas mesuré.
 * Pas de repli sur PM25 : une valeur PM2.5 lue sous un autre polluant serait
 * colorée sur une échelle fausse, sans que rien ne le signale.
 */
export const getMobileAirField = (
  pollutantCode: string
): MobileAirField | null => FIELD_BY_POLLUTANT.get(pollutantCode) ?? null;

/** Valeur d'un point pour ce polluant, ou null (non mesuré, absente, NaN). */
export const getMobileAirValue = (
  point: MobileAirDataPoint,
  pollutantCode: string
): number | null => {
  const field = getMobileAirField(pollutantCode);
  if (!field) return null;
  const raw = point[field];
  return typeof raw === "number" && !Number.isNaN(raw) ? raw : null;
};
