/**
 * Bound how long a screening assembly may run before failing closed.
 */

export class DeadlineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeadlineError";
  }
}

export const DEFAULT_REPORT_DEADLINE_MS = 45_000;

/**
 * Race `work` against a wall-clock deadline.
 */
export async function withDeadline<T>(
  work: Promise<T>,
  timeoutMs: number,
  message = "The screening lookup timed out. Please try again in a moment.",
): Promise<T> {
  if (timeoutMs <= 0) {
    throw new DeadlineError(message);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new DeadlineError(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
