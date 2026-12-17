import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { featureFlags } from "../config/featureFlags";
import { isDevRuntime } from "../lib/env";
import { WHATS_NEW_ENTRIES } from "../config/whatsNew/entries";
import {
  getUnseenEntries,
  getVisibleEntries,
  groupByVersion,
  shouldAutoOpen,
} from "../config/whatsNew/selectors";
import type { WhatsNewEntry, WhatsNewGroup } from "../config/whatsNew/types";
import {
  isReturningV3Visitor,
  readSeenWhatsNew,
  writeSeenWhatsNew,
} from "../config/whatsNew/whatsNewStorage";

/** Laisse la carte s'afficher avant d'ouvrir la modale. */
export const WHATS_NEW_AUTO_OPEN_DELAY_MS = 1200;

export interface UseWhatsNewOptions {
  /** Un tour guidé est en cours : pas d'ouverture automatique par-dessus. */
  isTourActive: boolean;
  /** Une autre modale est ouverte : l'ouverture automatique attend. */
  isBlocked: boolean;
  entries?: readonly WhatsNewEntry[];
  includeUnreleased?: boolean;
  autoOpenDelayMs?: number;
}

export interface UseWhatsNewResult {
  isOpen: boolean;
  open: () => void;
  /** Ferme la modale et marque toutes les nouveautés affichées comme vues. */
  close: () => void;
  groups: WhatsNewGroup[];
  unseenIds: ReadonlySet<string>;
  unseenCount: number;
  /**
   * La modale va s'ouvrir d'elle-même (nouveauté importante pas encore vue) :
   * les tutoriels attendent qu'elle soit passée pour ne pas se superposer.
   */
  isAutoOpenPending: boolean;
}

export const useWhatsNew = ({
  isTourActive,
  isBlocked,
  entries = WHATS_NEW_ENTRIES,
  includeUnreleased = featureFlags.whatsNewShowUnreleased || isDevRuntime(),
  autoOpenDelayMs = WHATS_NEW_AUTO_OPEN_DELAY_MS,
}: UseWhatsNewOptions): UseWhatsNewResult => {
  const visibleEntries = useMemo(
    () => getVisibleEntries(entries, includeUnreleased),
    [entries, includeUnreleased]
  );
  const groups = useMemo(() => groupByVersion(visibleEntries), [visibleEntries]);

  // undefined tant que le stockage n'est pas lu (rendu serveur, 1er rendu client)
  const [seenIds, setSeenIds] = useState<string[] | undefined>(undefined);
  const [autoOpenEligible, setAutoOpenEligible] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);
  const hasAutoOpenedRef = useRef(false);

  useEffect(() => {
    const stored = readSeenWhatsNew();

    if (stored === null && isReturningV3Visitor()) {
      // Ancien visiteur de la v3 : toute la v4 est nouvelle pour lui.
      writeSeenWhatsNew([]);
      setSeenIds([]);
      setAutoOpenEligible(shouldAutoOpen(visibleEntries, []));
      return;
    }

    if (stored === null) {
      // Premier passage : rien n'a été « manqué », tout est considéré comme vu.
      const allIds = visibleEntries.map((entry) => entry.id);
      writeSeenWhatsNew(allIds);
      setSeenIds(allIds);
      return;
    }

    setSeenIds(stored);
    setAutoOpenEligible(shouldAutoOpen(visibleEntries, stored));
    // Lecture unique au montage : les entrées sont figées au build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      !autoOpenEligible ||
      hasAutoOpenedRef.current ||
      isTourActive ||
      isBlocked ||
      isOpen
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      hasAutoOpenedRef.current = true;
      setHasAutoOpened(true);
      setIsOpen(true);
    }, autoOpenDelayMs);

    return () => window.clearTimeout(timeoutId);
  }, [autoOpenEligible, isTourActive, isBlocked, isOpen, autoOpenDelayMs]);

  const unseenIds = useMemo(
    () =>
      new Set(
        seenIds === undefined
          ? []
          : getUnseenEntries(visibleEntries, seenIds).map((entry) => entry.id)
      ),
    [seenIds, visibleEntries]
  );

  const open = useCallback(() => {
    hasAutoOpenedRef.current = true;
    setHasAutoOpened(true);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setSeenIds((previous) => {
      const next = Array.from(
        new Set([...(previous ?? []), ...visibleEntries.map((entry) => entry.id)])
      );
      writeSeenWhatsNew(next);
      return next;
    });
  }, [visibleEntries]);

  return {
    isOpen,
    open,
    close,
    groups,
    unseenIds,
    unseenCount: unseenIds.size,
    isAutoOpenPending: autoOpenEligible && !hasAutoOpened,
  };
};
