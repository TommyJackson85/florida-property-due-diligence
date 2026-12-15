import { describe, expect, it } from "vitest";
import {
  AddressGuardError,
  MAX_ADDRESS_LENGTH,
  normalizeAddressInput,
} from "./address";

describe("normalizeAddressInput", () => {
  it("trims a valid address", () => {
    expect(normalizeAddressInput("  40 Alton Road, Miami Beach, FL  ")).toBe(
      "40 Alton Road, Miami Beach, FL",
    );
  });

  it("rejects empty / whitespace", () => {
    expect(() => normalizeAddressInput("   ")).toThrow(AddressGuardError);
  });

  it("rejects non-strings", () => {
    expect(() => normalizeAddressInput(null)).toThrow(AddressGuardError);
    expect(() => normalizeAddressInput(42)).toThrow(AddressGuardError);
  });

  it("rejects overlong input before trim waste", () => {
    const long = "x".repeat(MAX_ADDRESS_LENGTH + 1);
    expect(() => normalizeAddressInput(long)).toThrow(/200 characters/);
  });
});
