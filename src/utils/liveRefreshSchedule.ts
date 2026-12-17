/**
 * Calendrier de l'actualisation automatique en live.
 *
 * Avant : un intervalle fixe (15 min, 1 h, 24 h) compté depuis l'activation.
 * Activée à 10:02, l'actualisation tombait toujours à H+02, avant la
 * publication d'AtmoRef : les stations restaient grises toute l'heure.
 *
 * Maintenant : chaque créneau terminé est rechargé à un décalage fixe après
 * sa fin, quand les données sont publiées, avec des rattrapages pour les
 * retards ponctuels. Délais mesurés le 2026-12-14 (PM2.5) :
 * - microspot (15 min, 1 h) : statut public moins d'une minute après la fin ;
 * - AtmoRef, stations rapides : 4 à 7 min après la fin ;
 * - AtmoRef, stations BAM : ~1 h après, grises de toute façon ;
 * - journalier : AtmoRef servi à partir de 00:00 UTC du lendemain, microspot
 *   publie entre 00:02 et 00:24 UTC (01:02–01:24 à Paris en hiver).
 *
 * Les créneaux sont calculés en UTC : les décalages de Paris sont des heures
 * entières, les fins de quart d'heure et d'heure tombent donc au même instant.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

type SlotSchedule = {
  /** Durée du créneau. */
  periodMs: number;
  /** Décalages après la fin du créneau (croissants, < periodMs). */
  offsetsMs: number[];
};

const SLOT_SCHEDULES: Record<string, SlotSchedule> = {
  // Une seule actualisation par quart d'heure : le suivant arrive vite.
  quartHeure: { periodMs: 15 * MINUTE_MS, offsetsMs: [8 * MINUTE_MS] },
  heure: {
    periodMs: HOUR_MS,
    offsetsMs: [8 * MINUTE_MS, 20 * MINUTE_MS, 40 * MINUTE_MS],
  },
  // Après 00:00 UTC : 01:30, 02:30 et 07:00 à Paris en hiver (+1 h l'été).
  jour: {
    periodMs: DAY_MS,
    offsetsMs: [30 * MINUTE_MS, 90 * MINUTE_MS, 6 * HOUR_MS],
  },
};

/** Pas sans créneau (Scan, ≤ 2 min) : rechargement simple toutes les minutes. */
export const UNSLOTTED_REFRESH_MS = MINUTE_MS;

/** Prochaine actualisation automatique, strictement après `now`. */
export const nextLiveRefreshAt = (timeStep: string, now: Date): Date => {
  const nowMs = now.getTime();
  const schedule = SLOT_SCHEDULES[timeStep];
  if (!schedule) return new Date(nowMs + UNSLOTTED_REFRESH_MS);

  const { periodMs, offsetsMs } = schedule;
  const lastSlotEndMs = Math.floor(nowMs / periodMs) * periodMs;
  for (const slotEndMs of [lastSlotEndMs, lastSlotEndMs + periodMs]) {
    for (const offsetMs of offsetsMs) {
      if (slotEndMs + offsetMs > nowMs) return new Date(slotEndMs + offsetMs);
    }
  }
  // Inatteignable : le premier décalage du créneau suivant est toujours après now.
  return new Date(lastSlotEndMs + periodMs + offsetsMs[0]);
};

/** Fréquence de comparaison de l'horloge à l'échéance (voir useAirQualityData). */
export const LIVE_REFRESH_CHECK_MS = 5_000;
