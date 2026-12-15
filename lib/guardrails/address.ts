/**
 * Shared address input guardrails for condo screening and GIS check.
 * Missing / invalid input fails closed — never treated as a valid lookup.
 */

export const MAX_ADDRESS_LENGTH = 200;

export class AddressGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AddressGuardError";
  }
}

/**
 * Trim and validate an address string before any network call.
 */
export function normalizeAddressInput(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AddressGuardError("Please provide an address string.");
  }

  if (raw.length > MAX_ADDRESS_LENGTH) {
    throw new AddressGuardError(
      `Please enter an address of ${MAX_ADDRESS_LENGTH} characters or fewer.`,
    );
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AddressGuardError("Please enter an address to check.");
  }

  return trimmed;
}
