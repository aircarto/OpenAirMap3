import { WHATS_NEW_STORAGE_KEY } from "./types";
import { LEGACY_V3_TOUR_STORAGE_KEY } from "../tours/types";

/**
 * Visiteur déjà venu sur la v3 : elle ne connaissait pas « Quoi de neuf »,
 * mais enregistrait les tutoriels vus ou fermés (ordinateur surtout : le
 * tutoriel démarrait seul à partir de 1280 px). Sert à lui présenter la
 * refonte au lieu de le traiter comme un nouveau visiteur.
 *
 * Seul repère fiable : `openairmap-locale` est aussi écrit par la v4 dès le
 * premier chargement.
 */
export const isReturningV3Visitor = (): boolean => {
  if (typeof localStorage === "undefined") {
    return false;
  }

  try {
    return localStorage.getItem(LEGACY_V3_TOUR_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
};

/**
 * Identifiants des nouveautés déjà vues.
 *
 * `null` = clé absente : premier passage (ou stockage indisponible). On le
 * distingue d'une liste vide pour ne pas présenter tout l'historique des
 * nouveautés à un visiteur qui découvre l'application.
 */
export const readSeenWhatsNew = (): string[] | null => {
  if (typeof localStorage === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(WHATS_NEW_STORAGE_KEY);
    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
};

export const writeSeenWhatsNew = (ids: readonly string[]): void => {
  if (typeof localStorage === "undefined") {
    return;
  }

  try {
    localStorage.setItem(
      WHATS_NEW_STORAGE_KEY,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // localStorage indisponible (mode privé, quota, etc.)
  }
};
