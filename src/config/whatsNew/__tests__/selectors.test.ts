import { describe, expect, it } from "vitest";
import {
  getUnseenEntries,
  getVisibleEntries,
  groupByVersion,
  shouldAutoOpen,
} from "../selectors";
import type { WhatsNewEntry } from "../types";

const entry = (
  id: string,
  version: string | null,
  important = false
): WhatsNewEntry => ({
  id,
  date: "2026-11-30",
  version,
  important,
  category: "feature",
});

const ENTRIES: WhatsNewEntry[] = [
  entry("a-venir", null, true),
  entry("v4-b", "4.0.0"),
  entry("v4-a", "4.0.0", true),
  entry("v3", "3.1.0"),
];

describe("getVisibleEntries", () => {
  it("masque les entrées non publiées par défaut", () => {
    expect(getVisibleEntries(ENTRIES, false).map((e) => e.id)).toEqual([
      "v4-b",
      "v4-a",
      "v3",
    ]);
  });

  it("garde les entrées non publiées en préprod", () => {
    expect(getVisibleEntries(ENTRIES, true)).toHaveLength(4);
  });
});

describe("groupByVersion", () => {
  it("regroupe par version en conservant l'ordre, non publiées en tête", () => {
    const groups = groupByVersion([
      entry("v4-b", "4.0.0"),
      entry("a-venir", null),
      entry("v4-a", "4.0.0"),
      entry("v3", "3.1.0"),
    ]);

    expect(groups.map((g) => g.version)).toEqual([null, "4.0.0", "3.1.0"]);
    expect(groups[1].entries.map((e) => e.id)).toEqual(["v4-b", "v4-a"]);
  });

  it("retourne une liste vide sans entrée", () => {
    expect(groupByVersion([])).toEqual([]);
  });
});

describe("getUnseenEntries", () => {
  it("retire les entrées déjà vues", () => {
    expect(
      getUnseenEntries(ENTRIES, ["v4-a", "inconnue"]).map((e) => e.id)
    ).toEqual(["a-venir", "v4-b", "v3"]);
  });
});

describe("shouldAutoOpen", () => {
  const published = getVisibleEntries(ENTRIES, false);

  it("n'ouvre pas au premier passage", () => {
    expect(shouldAutoOpen(published, null)).toBe(false);
  });

  it("ouvre si une entrée importante n'a pas été vue", () => {
    expect(shouldAutoOpen(published, ["v4-b", "v3"])).toBe(true);
  });

  it("n'ouvre pas pour des entrées non importantes", () => {
    expect(shouldAutoOpen(published, ["v4-a"])).toBe(false);
  });

  it("n'ouvre pas quand tout a été vu", () => {
    expect(shouldAutoOpen(published, ["v4-a", "v4-b", "v3"])).toBe(false);
  });
});
