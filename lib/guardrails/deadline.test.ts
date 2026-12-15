import { describe, expect, it } from "vitest";
import { DeadlineError, withDeadline } from "./deadline";

describe("withDeadline", () => {
  it("returns the work result when it finishes in time", async () => {
    await expect(
      withDeadline(Promise.resolve("ok"), 1_000),
    ).resolves.toBe("ok");
  });

  it("rejects when the deadline elapses first", async () => {
    const slow = new Promise<string>((resolve) => {
      setTimeout(() => resolve("late"), 200);
    });
    await expect(withDeadline(slow, 20)).rejects.toBeInstanceOf(DeadlineError);
  });
});
