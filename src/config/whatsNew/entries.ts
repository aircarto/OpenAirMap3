import rawEntries from "./entries.json";
import type { WhatsNewEntry } from "./types";

/** Entrées « Quoi de neuf », de la plus récente à la plus ancienne. */
export const WHATS_NEW_ENTRIES = rawEntries as WhatsNewEntry[];
