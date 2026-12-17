import { describe, expect, it } from "vitest";
import { WHATS_NEW_ENTRIES } from "../entries";
import { WHATS_NEW_CATEGORIES } from "../types";
import fr from "../../../locales/fr.json";
import en from "../../../locales/en.json";
import es from "../../../locales/es.json";
import it_ from "../../../locales/it.json";
import de from "../../../locales/de.json";
import ar from "../../../locales/ar.json";

/**
 * Garde-fou de rédaction : chaque nouveauté doit être valide et traduite dans
 * les 6 langues, sinon la modale afficherait des clés brutes.
 */

type Locale = Record<string, unknown>;

const LOCALES: Record<string, Locale> = { fr, en, es, it: it_, de, ar };

const getPath = (obj: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === "object"
          ? (acc as Record<string, unknown>)[key]
          : undefined,
      obj
    );

const UI_KEYS = [
  "whatsNew.title",
  "whatsNew.intro",
  "whatsNew.version",
  "whatsNew.upcoming",
  "whatsNew.upcomingNote",
  "whatsNew.newBadge",
  "whatsNew.empty",
  "whatsNew.close",
  "whatsNew.gotIt",
  ...WHATS_NEW_CATEGORIES.map((c) => `whatsNew.categories.${c}`),
  "infoModal.newsTitle",
  "infoModal.newsText",
  "infoModal.newsButton",
  "infoModal.newsUnseen",
];

describe("entrées « Quoi de neuf »", () => {
  it("ont des identifiants uniques en kebab-case", () => {
    const ids = WHATS_NEW_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("ont des métadonnées valides", () => {
    for (const entry of WHATS_NEW_ENTRIES) {
      expect(entry.date, entry.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(entry.date)), entry.id).toBe(false);
      if (entry.version !== null) {
        expect(entry.version, entry.id).toMatch(/^\d+\.\d+\.\d+$/);
      }
      expect(typeof entry.important, entry.id).toBe("boolean");
      expect(WHATS_NEW_CATEGORIES, entry.id).toContain(entry.category);
    }
  });

  it("placent les entrées non publiées avant les publiées", () => {
    const firstPublished = WHATS_NEW_ENTRIES.findIndex((e) => e.version !== null);
    if (firstPublished === -1) return;
    const unreleasedAfter = WHATS_NEW_ENTRIES.slice(firstPublished).some(
      (e) => e.version === null
    );
    expect(unreleasedAfter).toBe(false);
  });

  for (const [lang, locale] of Object.entries(LOCALES)) {
    it(`sont traduites en ${lang}`, () => {
      for (const entry of WHATS_NEW_ENTRIES) {
        for (const field of ["title", "body"]) {
          const value = getPath(locale, `whatsNew.entries.${entry.id}.${field}`);
          expect(typeof value, `${lang} : ${entry.id}.${field}`).toBe("string");
          expect((value as string).trim(), `${lang} : ${entry.id}.${field}`).not.toBe("");
        }
      }
    });

    it(`ont leurs libellés d'interface en ${lang}`, () => {
      for (const key of UI_KEYS) {
        expect(typeof getPath(locale, key), `${lang} : ${key}`).toBe("string");
      }
    });
  }
});
