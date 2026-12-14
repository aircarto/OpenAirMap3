import { describe, it, expect } from "vitest";
import { nextLiveRefreshAt } from "../liveRefreshSchedule";

const utc = (iso: string) => new Date(iso);
const next = (step: string, nowIso: string) =>
  nextLiveRefreshAt(step, utc(nowIso)).toISOString();

describe("nextLiveRefreshAt", () => {
  it.each([
    // Activée à H+02 : l'ancienne actualisation tombait à H+02 chaque heure.
    ["10:02:00", "10:08:00"],
    ["10:08:00", "10:20:00"], // échéance atteinte → rattrapage suivant
    ["10:19:59", "10:20:00"],
    ["10:30:00", "10:40:00"],
    ["10:40:00", "11:08:00"],
    ["10:59:00", "11:08:00"],
  ])("heure : à %s UTC → %s", (now, expected) => {
    expect(next("heure", `2026-12-14T${now}.000Z`)).toBe(
      `2026-12-14T${expected}.000Z`,
    );
  });

  it.each([
    ["10:02:00", "10:08:00"],
    ["10:08:00", "10:23:00"],
    ["10:14:00", "10:23:00"],
    ["10:52:00", "10:53:00"],
    ["10:53:00", "11:08:00"],
  ])("quart d'heure : à %s UTC → %s", (now, expected) => {
    expect(next("quartHeure", `2026-12-14T${now}.000Z`)).toBe(
      `2026-12-14T${expected}.000Z`,
    );
  });

  it.each([
    // 23:10 UTC = 00:10 à Paris : la veille n'est pas encore publiée.
    ["2026-12-13T23:10:00.000Z", "2026-12-14T00:30:00.000Z"],
    ["2026-12-14T00:30:00.000Z", "2026-12-14T01:30:00.000Z"],
    ["2026-12-14T01:30:00.000Z", "2026-12-14T06:00:00.000Z"],
    ["2026-12-14T15:00:00.000Z", "2026-12-15T00:30:00.000Z"],
  ])("jour : à %s → %s", (now, expected) => {
    expect(next("jour", now)).toBe(expected);
  });

  it("jour : la première actualisation suit la publication AtmoRef et microspot", () => {
    // AtmoRef sert la veille à partir de 00:00 UTC, microspot la publie
    // au plus tard vers 00:24 UTC (mesuré en base le 2026-12-14).
    const at = nextLiveRefreshAt("jour", utc("2026-12-13T23:59:00.000Z"));
    expect(at.toISOString()).toBe("2026-12-14T00:30:00.000Z");
  });

  it.each(["instantane", "deuxMin"])(
    "%s : une minute plus tard, sans calage",
    (step) => {
      expect(next(step, "2026-12-14T10:02:17.000Z")).toBe(
        "2026-12-14T10:03:17.000Z",
      );
    },
  );

  it("l'échéance est toujours strictement après maintenant", () => {
    const start = Date.parse("2026-12-13T22:00:00.000Z");
    for (const step of ["quartHeure", "heure", "jour"]) {
      for (let t = start; t < start + 26 * 3_600_000; t += 7 * 60_000 + 13_000) {
        const at = nextLiveRefreshAt(step, new Date(t)).getTime();
        expect(at).toBeGreaterThan(t);
      }
    }
  });
});
