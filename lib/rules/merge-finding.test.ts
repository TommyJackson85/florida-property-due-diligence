import { describe, expect, it } from "vitest";
import type { Finding } from "@/lib/types/report";
import { mergeFinding, mergeFindings } from "./merge-finding";
import { createPlaceholderFinding } from "./placeholders";

function finding(
  key: string,
  overrides: Partial<Finding> = {},
): Finding {
  return {
    ...createPlaceholderFinding({
      key,
      label: key,
      category: "structure",
    }),
    ...overrides,
  };
}

describe("mergeFinding", () => {
  it("replaces an existing key in place and keeps order", () => {
    const base = [
      finding("a", { value: "1" }),
      finding("b", { value: "2" }),
      finding("c", { value: "3" }),
    ];
    const next = finding("b", {
      status: "found",
      value: "replaced",
      severity: "watch",
    });
    const merged = mergeFinding(base, next);
    expect(merged.map((f) => f.key)).toEqual(["a", "b", "c"]);
    expect(merged[1]).toEqual(next);
    expect(merged).toHaveLength(3);
  });

  it("appends when the key is new", () => {
    const base = [finding("a")];
    const next = finding("z", { status: "found", value: "new" });
    const merged = mergeFinding(base, next);
    expect(merged.map((f) => f.key)).toEqual(["a", "z"]);
    expect(merged[1]?.value).toBe("new");
  });
});

describe("mergeFindings", () => {
  it("applies each next finding in order (last wins on collision)", () => {
    const base = [finding("a", { value: "old" }), finding("b")];
    const merged = mergeFindings(base, [
      finding("a", { status: "found", value: "first" }),
      finding("a", { status: "found", value: "second" }),
      finding("c", { status: "unknown", value: null }),
    ]);
    expect(merged.map((f) => f.key)).toEqual(["a", "b", "c"]);
    expect(merged.find((f) => f.key === "a")?.value).toBe("second");
  });
});
