import { describe, expect, it } from "vitest";
import {
  SCREENING_LOADING_STAGES,
  screeningStageAt,
} from "./screening-loading";

describe("screening loading stages", () => {
  it("starts with the first stage", () => {
    expect(screeningStageAt(0)).toBe(SCREENING_LOADING_STAGES[0]?.label);
  });

  it("advances by elapsed time", () => {
    expect(screeningStageAt(3_000)).toBe(SCREENING_LOADING_STAGES[1]?.label);
    expect(screeningStageAt(40_000)).toBe(
      SCREENING_LOADING_STAGES[SCREENING_LOADING_STAGES.length - 1]?.label,
    );
  });

  it("treats negative / non-finite elapsed as zero", () => {
    expect(screeningStageAt(-10)).toBe(SCREENING_LOADING_STAGES[0]?.label);
    expect(screeningStageAt(Number.NaN)).toBe(
      SCREENING_LOADING_STAGES[0]?.label,
    );
  });
});
