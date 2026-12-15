/**
 * Soft-fail helper: expected provider errors become null results so the
 * report can continue with unknown / not_found findings (never "safe").
 */

export type SoftResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export async function softLookup<T>(
  run: () => Promise<T>,
  isExpectedError: (error: unknown) => error is Error,
  fallbackMessage: string,
): Promise<SoftResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (isExpectedError(error)) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: fallbackMessage };
  }
}

export function softSync<T>(
  run: () => T,
  isExpectedError: (error: unknown) => error is Error,
  fallbackMessage: string,
): SoftResult<T> {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    if (isExpectedError(error)) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: fallbackMessage };
  }
}
