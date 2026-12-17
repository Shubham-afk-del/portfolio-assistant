/**
 * One clock for a visitor's question.
 *
 * Every stage between the question and the last word has a limit of its own:
 * the reranker 10 seconds, each answer model 12 to start, and up to three
 * answer models. Added up on a slow day they ran past the route's maxDuration,
 * and the platform stopped the function before it could tell the visitor
 * anything: the sources showed and the answer never came (seen 17 Dec 2026,
 * 30.2 seconds, with Gemini answering "high demand"). With one deadline, each
 * stage takes only what is left, a stage that would not fit is skipped, and
 * the route always has time to write its own notice.
 */

export class DeadlineError extends Error {
  constructor(message = "out of time for this question") {
    super(message);
    this.name = "DeadlineError";
  }
}

export interface Deadline {
  /** Milliseconds left, never below 0. */
  remaining(): number;
  /**
   * The time a stage may take: at most `capMs`, and leaving `reserveMs` of the
   * budget for what has to come after it. 0 when that does not fit.
   */
  allow(capMs: number, reserveMs?: number): number;
}

export function createDeadline(budgetMs: number, now: () => number = Date.now): Deadline {
  const end = now() + budgetMs;
  return {
    remaining: () => Math.max(0, end - now()),
    allow: (capMs, reserveMs = 0) => Math.max(0, Math.min(capMs, end - now() - reserveMs)),
  };
}

/**
 * Passes `source` through until the deadline, then throws DeadlineError, so a
 * reply still streaming when time runs out ends with the route's cut-off note
 * rather than with the platform stopping the function mid-sentence.
 *
 * The source is told to stop but not waited on: a read blocked on a stalled
 * network stream may never settle, and its own request timeout ends it.
 */
export async function* untilDeadline<T>(source: AsyncIterable<T>, deadline: Deadline): AsyncGenerator<T> {
  const iterator = source[Symbol.asyncIterator]();
  try {
    for (;;) {
      const left = deadline.remaining();
      if (left <= 0) throw new DeadlineError("the answer was still streaming when time ran out");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new DeadlineError("the answer was still streaming when time ran out"));
        }, left);
      });
      const pending = iterator.next();
      // If time runs out first, a failure of this read arrives after the
      // deadline has already been reported; it must not go unhandled.
      pending.catch(() => undefined);
      let next: IteratorResult<T>;
      try {
        next = await Promise.race([pending, late]);
      } finally {
        clearTimeout(timer);
      }
      if (next.done === true) return;
      yield next.value;
    }
  } finally {
    void iterator.return?.()?.catch(() => undefined);
  }
}
