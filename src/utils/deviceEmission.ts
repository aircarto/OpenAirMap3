import type { MeasurementDevice } from "../types";
import { getSensorAgeSeconds } from "./sensorLastSeen";

/**
 * Au-delà, un microcapteur sans valeur est dit hors ligne.
 *
 * Doit rester supérieur à la durée du cache de /lists/devices (30 min) : sinon
 * un capteur qui émet passerait hors ligne du seul fait de l'âge du cache.
 */
export const EMITTING_MAX_SECONDS = 60 * 60;

type EmissionDevice = Pick<MeasurementDevice, "status" | "lastEmission">;

/** Le plus récent de deux horodatages ISO ; ignore les absents et invalides. */
export const latestTimestamp = (
  a: string | null | undefined,
  b: string | null | undefined
): string | undefined => {
  const timeOf = (value: string | null | undefined) =>
    value ? Date.parse(value) : NaN;
  const [timeA, timeB] = [timeOf(a), timeOf(b)];
  if (Number.isNaN(timeA)) return Number.isNaN(timeB) ? undefined : b!;
  return timeB > timeA ? b! : a!;
};

/**
 * Clé de traduction expliquant pourquoi un capteur est gris, ou null s'il a une
 * valeur ou si sa dernière émission est inconnue.
 */
export const getNoValueReasonKey = (
  device: EmissionDevice | null | undefined,
  now: number = Date.now()
): "tooltip.noValueEmitting" | "tooltip.noValueOffline" | null => {
  if (device?.status !== "inactive") return null;
  const age = getSensorAgeSeconds({ timeUTC: device.lastEmission }, now);
  if (age === null) return null;
  return age <= EMITTING_MAX_SECONDS
    ? "tooltip.noValueEmitting"
    : "tooltip.noValueOffline";
};
