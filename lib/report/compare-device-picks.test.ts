import { describe, expect, it } from "vitest";
import {
  buildCompareDevicePicks,
  compareDevicePickTitle,
} from "./compare-device-picks";

describe("compare device picks", () => {
  it("prefers saved labels and dedupes overlapping recent entries", () => {
    const picks = buildCompareDevicePicks({
      saved: [
        {
          address: "40 Alton Road, Miami Beach, FL",
          label: "Murano",
          outcome: "hold",
          savedAt: "2026-12-17T12:00:00.000Z",
        },
      ],
      recent: [
        {
          address: "40  alton road, miami beach, fl",
          outcome: "pass",
          recordedAt: "2026-12-17T13:00:00.000Z",
        },
        {
          address: "100 SE 2nd St, Miami, FL",
          outcome: "continue",
          recordedAt: "2026-12-17T14:00:00.000Z",
        },
      ],
    });
    expect(picks).toHaveLength(2);
    expect(picks[0]).toMatchObject({
      label: "Murano",
      source: "saved",
      outcome: "hold",
    });
    expect(picks[1]?.source).toBe("recent");
    expect(compareDevicePickTitle(picks[0]!)).toBe("Murano");
    expect(compareDevicePickTitle(picks[1]!)).toBe(
      "100 SE 2nd St, Miami, FL",
    );
  });

  it("caps the list", () => {
    const recent = Array.from({ length: 20 }, (_, i) => ({
      address: `${i} Main St, Miami, FL`,
      outcome: "hold" as const,
      recordedAt: `2026-12-17T12:${String(i).padStart(2, "0")}:00.000Z`,
    }));
    expect(buildCompareDevicePicks({ recent, max: 5 })).toHaveLength(5);
  });
});
