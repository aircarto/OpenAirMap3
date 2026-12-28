import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "openairmap-show-silent-sensors";
const CHANGE_EVENT = "openairmap:show-silent-sensors-change";

const readPreference = (): boolean => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "shown";
  } catch {
    return false;
  }
};

/**
 * Microcapteurs muets depuis longtemps : masqués par défaut sur la carte.
 *
 * Réglage retenu d'une visite à l'autre, et partagé entre le menu Sources qui
 * le modifie et la carte qui l'applique.
 */
export const useShowSilentSensors = (): [boolean, (shown: boolean) => void] => {
  // Lu après le montage : le rendu serveur ne connaît pas le localStorage.
  const [shown, setShown] = useState(false);

  useEffect(() => {
    setShown(readPreference());
    // La valeur voyage avec l'événement : le réglage vaut pour la session même
    // si le stockage est indisponible (navigation privée).
    const onChange = (event: Event) =>
      setShown((event as CustomEvent<boolean>).detail);
    const onStorage = () => setShown(readPreference());
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    try {
      if (next) window.localStorage.setItem(STORAGE_KEY, "shown");
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Stockage indisponible : réglage pour la session.
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  }, []);

  return [shown, update];
};
