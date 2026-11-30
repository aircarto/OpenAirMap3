import type { WhatsNewEntry, WhatsNewGroup } from "./types";

/**
 * Entrées affichables : les entrées publiées, plus les non publiées
 * (`version: null`) quand `includeUnreleased` est vrai (préprod, dev).
 */
export const getVisibleEntries = (
  entries: readonly WhatsNewEntry[],
  includeUnreleased: boolean
): WhatsNewEntry[] =>
  entries.filter((entry) => includeUnreleased || entry.version !== null);

/**
 * Regroupe par version en conservant l'ordre du fichier (plus récent en tête).
 * Les entrées non publiées forment toujours le premier groupe.
 */
export const groupByVersion = (
  entries: readonly WhatsNewEntry[]
): WhatsNewGroup[] => {
  const groups: WhatsNewGroup[] = [];
  const unreleased = entries.filter((entry) => entry.version === null);

  if (unreleased.length > 0) {
    groups.push({ version: null, entries: unreleased });
  }

  for (const entry of entries) {
    if (entry.version === null) continue;
    const group = groups.find((g) => g.version === entry.version);
    if (group) {
      group.entries.push(entry);
    } else {
      groups.push({ version: entry.version, entries: [entry] });
    }
  }

  return groups;
};

export const getUnseenEntries = (
  entries: readonly WhatsNewEntry[],
  seenIds: readonly string[]
): WhatsNewEntry[] => {
  const seen = new Set(seenIds);
  return entries.filter((entry) => !seen.has(entry.id));
};

/**
 * Ouverture automatique : seulement pour un visiteur déjà venu (`seenIds`
 * non nul) qui n'a pas vu au moins une nouveauté marquée `important`.
 */
export const shouldAutoOpen = (
  entries: readonly WhatsNewEntry[],
  seenIds: readonly string[] | null
): boolean =>
  seenIds !== null &&
  getUnseenEntries(entries, seenIds).some((entry) => entry.important);
