import { useCallback, useMemo, useState } from "react";
import { lastCompletedSlotInstant, type MapInstant } from "../utils/mapInstant";

/**
 * Créneau live de la TimeBar, calé sur l'heure du dernier chargement des
 * données et non sur l'heure d'ouverture de la page.
 *
 * Les services grisent toute mesure hors du créneau live à l'instant du fetch
 * (`isInLiveSlot`) : la TimeBar doit afficher ce même créneau. Elle n'avance
 * donc qu'avec les données, via `syncLiveClock(lastRefresh)`.
 *
 * - `liveInstant` garde la même identité tant que le créneau ne change pas.
 * - `liveNow` est l'instant à passer aux calculs de fenêtre (TimeBar, buffers),
 *   lui aussi stable dans un créneau.
 */
export const useLiveSlot = (timeStep: string) => {
  const [liveClock, setLiveClock] = useState(() => new Date());

  const current = lastCompletedSlotInstant(timeStep, liveClock);
  const liveInstant: MapInstant = useMemo(
    () => current,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identité stable dans un créneau
    [current.date, current.hour, current.minute],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recalculé seulement au changement de créneau
  const liveNow = useMemo(() => liveClock, [liveInstant, timeStep]);

  const syncLiveClock = useCallback((fetchedAt: Date | null) => {
    if (fetchedAt) setLiveClock(fetchedAt);
  }, []);

  return { liveInstant, liveNow, syncLiveClock };
};
