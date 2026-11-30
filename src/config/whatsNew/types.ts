/**
 * « Quoi de neuf » : nouveautés présentées aux utilisateurs.
 *
 * Les métadonnées vivent dans `entries.json`, les textes dans les locales
 * (`whatsNew.entries.<id>.title` / `.body`). Procédure : docs/CHANGELOG_ET_RELEASES.md
 */

export type WhatsNewCategory = "feature" | "improvement" | "fix";

export interface WhatsNewEntry {
  /** Identifiant stable (kebab-case), clé des textes dans les locales. */
  id: string;
  /** Date d'ajout de l'entrée (YYYY-MM-DD). */
  date: string;
  /**
   * Version de publication (`4.0.0`), ou `null` tant que l'entrée n'est pas
   * publiée : `npm run release` la renseigne au moment de la release.
   */
  version: string | null;
  /** Ouvre automatiquement la modale pour les utilisateurs qui ne l'ont pas vue. */
  important: boolean;
  category: WhatsNewCategory;
}

export interface WhatsNewGroup {
  /** `null` : entrées pas encore publiées (« Prochaine version »). */
  version: string | null;
  entries: WhatsNewEntry[];
}

export const WHATS_NEW_STORAGE_KEY = "openairmap-whats-new-seen";

export const WHATS_NEW_CATEGORIES: readonly WhatsNewCategory[] = [
  "feature",
  "improvement",
  "fix",
];
