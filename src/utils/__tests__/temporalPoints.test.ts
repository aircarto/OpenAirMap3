import { describe, expect, it } from "vitest";
import { dedupeTemporalPoints } from "../temporalPoints";

describe("dedupeTemporalPoints", () => {
  it("garde le premier point d'un même instant, même écrit différemment", () => {
    const points = [
      { timestamp: "2026-01-31T00:00:00Z", source: "tranche 1" },
      { timestamp: "2026-01-31T00:00:00.000Z", source: "tranche 2" },
      { timestamp: "2026-01-31T01:00:00Z", source: "tranche 2" },
    ];

    expect(dedupeTemporalPoints(points).map((p) => p.source)).toEqual([
      "tranche 1",
      "tranche 2",
    ]);
  });
});
