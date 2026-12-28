import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "openairmap-chart-threshold-background";
const CHANGE_EVENT = "openairmap:threshold-background-change";

const readPreference = (): boolean => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "hidden";
  } catch {
    return true;
  }
};

/**
 * Fond coloré des seuils derrière les courbes : affiché par défaut.
 *
 * Réglage d'accessibilité (couleurs mal distinguées) : il est retenu d'une
 * visite à l'autre et partagé par tous les graphiques des panneaux, au lieu
 * d'être à refaire à chaque station ouverte.
 */
export const useThresholdBackgroundPreference = (): [
  boolean,
  (shown: boolean) => void,
] => {
  // Lu après le montage : le rendu serveur ne connaît pas le localStorage.
  const [shown, setShown] = useState(true);

  useEffect(() => {
    setShown(readPreference());
    const sync = () => setShown(readPreference());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    setShown(next);
    try {
      if (next) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, "hidden");
    } catch {
      // Stockage indisponible (navigation privée) : réglage pour la session.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [shown, update];
};
