import { describe, expect, it } from "vitest";
import {
  COMPLIANCE_OPEN_ITEMS,
  complianceItemsNeedingCounsel,
  complianceOpenItemsByStatus,
} from "./open-items";

describe("COMPLIANCE_OPEN_ITEMS", () => {
  it("lists counsel blockers and the do-not-merge spoof PR", () => {
    expect(COMPLIANCE_OPEN_ITEMS.length).toBeGreaterThanOrEqual(2);
    for (const item of COMPLIANCE_OPEN_ITEMS) {
      expect(item.id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.detail.length).toBeGreaterThan(20);
      expect(item.refs.length).toBeGreaterThan(0);
    }
    expect(
      COMPLIANCE_OPEN_ITEMS.some(
        (i) => i.id === "snapshot-commercial-redistribution",
      ),
    ).toBe(true);
    const spoof = COMPLIANCE_OPEN_ITEMS.find(
      (i) => i.id === "dbpr-cloudflare-browser-ua-spoof",
    );
    expect(spoof?.status).toBe("do_not_merge");
    expect(spoof?.pr).toBe(98);
    const superseded = COMPLIANCE_OPEN_ITEMS.find(
      (i) => i.id === "compare-snapshots-metric-pr-97",
    );
    expect(superseded?.status).toBe("product_decision");
    expect(superseded?.pr).toBe(97);
  });

  it("separates needs_counsel from do_not_merge", () => {
    expect(complianceItemsNeedingCounsel().length).toBeGreaterThan(0);
    expect(
      complianceOpenItemsByStatus("do_not_merge").every(
        (i) => i.status === "do_not_merge",
      ),
    ).toBe(true);
    expect(
      complianceOpenItemsByStatus("product_decision").some((i) => i.pr === 97),
    ).toBe(true);
  });
});
