// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSeenWhatsNew, writeSeenWhatsNew } from "../whatsNewStorage";
import { WHATS_NEW_STORAGE_KEY } from "../types";

describe("whatsNewStorage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("retourne null au premier passage (clé absente)", () => {
    expect(readSeenWhatsNew()).toBeNull();
  });

  it("persiste les identifiants vus sans doublon", () => {
    writeSeenWhatsNew(["a", "b", "a"]);

    expect(readSeenWhatsNew()).toEqual(["a", "b"]);
  });

  it("distingue une liste vide d'une clé absente", () => {
    writeSeenWhatsNew([]);

    expect(readSeenWhatsNew()).toEqual([]);
  });

  it("retourne une liste vide si la valeur est corrompue", () => {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, "{invalide");
    expect(readSeenWhatsNew()).toEqual([]);

    localStorage.setItem(WHATS_NEW_STORAGE_KEY, '{"a":1}');
    expect(readSeenWhatsNew()).toEqual([]);

    localStorage.setItem(WHATS_NEW_STORAGE_KEY, '["a",2,null]');
    expect(readSeenWhatsNew()).toEqual(["a"]);
  });

  it("ignore les erreurs d'écriture localStorage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    expect(() => writeSeenWhatsNew(["a"])).not.toThrow();
  });
});
