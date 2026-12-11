const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * AirCarto date son agrégat journalier (`freq=1d`) en fin de fenêtre UTC :
 * la moyenne du jour J est datée J+1 00:00Z. Pour obtenir le dernier jour
 * voulu, la requête doit aller jusqu'au minuit UTC suivant, sans dépasser
 * maintenant.
 */
export const extendNebuleAirDailyEnd = (
  end: Date,
  now: Date = new Date()
): Date => {
  const nextUtcMidnight = Math.ceil(end.getTime() / DAY_MS) * DAY_MS;
  return new Date(Math.min(nextUtcMidnight, now.getTime()));
};

/**
 * Ramène un horodatage journalier AirCarto au début du jour moyenné, comme
 * AtmoRef et microspot (`J 00:00Z` = moyenne du jour J).
 *
 * Renvoie null pour un jour incomplet, à écarter :
 * - le dernier point d'une requête, daté de sa borne de fin (jour en cours) ;
 * - le premier, quand la requête commence en cours de jour UTC (minuit de
 *   Paris = 23:00Z ou 22:00Z), qui ne moyenne que la fin de la veille.
 */
export const normalizeNebuleAirDailyTimestamp = (
  time: string,
  fetchStartMs: number
): string | null => {
  const ms = Date.parse(time);
  if (Number.isNaN(ms) || ms % DAY_MS !== 0) return null;
  const dayStartMs = ms - DAY_MS;
  if (dayStartMs < fetchStartMs) return null;
  return new Date(dayStartMs).toISOString();
};
