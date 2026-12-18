import { describe, expect, it } from "vitest";
import { clientKeyFromHeaders, clientKeyFromRequest } from "./client-key";

describe("clientKeyFromHeaders", () => {
  it("prefers the first x-forwarded-for hop", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.1, 10.0.0.1",
      "x-real-ip": "10.0.0.9",
    });
    expect(clientKeyFromHeaders(headers)).toBe("ip:203.0.113.1");
    expect(clientKeyFromHeaders(headers, "compliance")).toBe(
      "compliance:203.0.113.1",
    );
  });

  it("falls back to x-real-ip then anonymous", () => {
    expect(
      clientKeyFromHeaders(new Headers({ "x-real-ip": "198.51.100.2" })),
    ).toBe("ip:198.51.100.2");
    expect(clientKeyFromHeaders(new Headers())).toBe("ip:anonymous");
  });
});

describe("clientKeyFromRequest", () => {
  it("reads from the request headers", () => {
    const request = new Request("https://example.com/api/compliance", {
      headers: { "x-forwarded-for": "192.0.2.10" },
    });
    expect(clientKeyFromRequest(request, "compliance")).toBe(
      "compliance:192.0.2.10",
    );
  });
});
