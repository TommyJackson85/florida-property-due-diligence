import { describe, expect, it } from "vitest";
import { softLookup, softSync } from "./soft";

class ExpectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExpectedError";
  }
}

function isExpected(error: unknown): error is Error {
  return error instanceof ExpectedError;
}

describe("softLookup", () => {
  it("returns ok values", async () => {
    const result = await softLookup(
      async () => 7,
      isExpected,
      "fallback",
    );
    expect(result).toEqual({ ok: true, value: 7 });
  });

  it("maps expected errors to soft failures", async () => {
    const result = await softLookup(
      async () => {
        throw new ExpectedError("upstream down");
      },
      isExpected,
      "fallback",
    );
    expect(result).toEqual({ ok: false, error: "upstream down" });
  });

  it("uses the fallback for unexpected errors", async () => {
    const result = await softLookup(
      async () => {
        throw new Error("boom");
      },
      isExpected,
      "fallback",
    );
    expect(result).toEqual({ ok: false, error: "fallback" });
  });
});

describe("softSync", () => {
  it("mirrors softLookup for sync work", () => {
    expect(
      softSync(() => "yes", isExpected, "fallback"),
    ).toEqual({ ok: true, value: "yes" });
    expect(
      softSync(
        () => {
          throw new ExpectedError("no");
        },
        isExpected,
        "fallback",
      ),
    ).toEqual({ ok: false, error: "no" });
  });
});
