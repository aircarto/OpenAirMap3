import { useSyncExternalStore } from "react";

const STORAGE_KEY = "openairmap-show-silent-sensors";

/**
 * Valeur de la session : choix fait dans le menu ou imposé par l'URL. `null` :
 * la préférence enregistrée s'applique.
 */
let sessionValue: boolean | null = null;
const listeners = new Set<() => void>();

const readPreference = (): boolean => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "shown";
  } catch {
    return false;
  }
};

const getSnapshot = (): boolean => sessionValue ?? readPreference();
// Le rendu serveur ne connaît ni l'URL ni le localStorage.
const getServerSnapshot = (): boolean => false;

const setSessionValue = (next: boolean | null): void => {
  sessionValue = next;
  listeners.forEach((listener) => listener());
};

// Réglage changé dans un autre onglet. `key` vaut null après un `clear()`. Les
// autres clés sont ignorées : elles annuleraient la valeur imposée par un lien.
const onStorage = (event: StorageEvent): void => {
  if (event.key === null || event.key === STORAGE_KEY) setSessionValue(null);
};

const subscribe = (listener: () => void): (() => void) => {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
};

const updatePreference = (next: boolean): void => {
  try {
    if (next) window.localStorage.setItem(STORAGE_KEY, "shown");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Stockage indisponible : réglage pour la session.
  }
  setSessionValue(next);
};

/**
 * Applique la valeur portée par l'URL, sans modifier la préférence enregistrée :
 * ouvrir le lien d'un tiers ne doit pas changer les visites suivantes.
 */
export const applySilentSensorsFromUrl = (shown: boolean | null): void =>
  setSessionValue(shown);

/**
 * Microcapteurs muets depuis longtemps : masqués par défaut sur la carte.
 *
 * Réglage retenu d'une visite à l'autre, transmis par l'URL, et partagé entre le
 * menu Sources qui le modifie et la carte qui l'applique.
 */
export const useShowSilentSensors = (): [boolean, (shown: boolean) => void] => [
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot),
  updatePreference,
];
