import assert from "node:assert/strict";
import { test } from "node:test";
import { DeadlineError, createDeadline, untilDeadline } from "./deadline";

/** A clock the test moves by hand. */
function clock(start = 1_000_000): { now: () => number; advance: (ms: number) => void } {
  let time = start;
  return { now: () => time, advance: (ms) => (time += ms) };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

test("the time left counts down and never goes below zero", () => {
  const c = clock();
  const deadline = createDeadline(50_000, c.now);
  assert.equal(deadline.remaining(), 50_000);
  c.advance(20_000);
  assert.equal(deadline.remaining(), 30_000);
  c.advance(40_000);
  assert.equal(deadline.remaining(), 0);
});

test("a stage gets its cap while the budget is large", () => {
  const c = clock();
  const deadline = createDeadline(50_000, c.now);
  // The reranker's 10 seconds, keeping 16 back for the answer.
  assert.equal(deadline.allow(10_000, 16_000), 10_000);
});

test("a stage gets only what is left after its reserve once time runs short", () => {
  const c = clock();
  const deadline = createDeadline(50_000, c.now);
  c.advance(39_000);
  // 11 seconds left: an answer model may start within 7, keeping 4 for the answer.
  assert.equal(deadline.allow(12_000, 4_000), 7_000);
});

test("a stage that would not fit gets nothing", () => {
  const c = clock();
  const deadline = createDeadline(50_000, c.now);
  c.advance(47_000);
  assert.equal(deadline.allow(12_000, 4_000), 0);
  c.advance(10_000);
  assert.equal(deadline.allow(12_000), 0);
});

test("an answer that finishes in time passes through whole", async () => {
  async function* answer(): AsyncGenerator<string> {
    yield "Shubham's dissertation ";
    yield "measured refund splitting.";
  }
  const parts: string[] = [];
  for await (const part of untilDeadline(answer(), createDeadline(1_000))) parts.push(part);
  assert.deepEqual(parts, ["Shubham's dissertation ", "measured refund splitting."]);
});

test("an answer still streaming at the deadline stops with a DeadlineError, keeping what came", async () => {
  let stopped = false;
  async function* stalls(): AsyncGenerator<string> {
    try {
      yield "The first sentence arrived.";
      await sleep(5_000);
      yield "This never arrives.";
    } finally {
      stopped = true;
    }
  }
  const parts: string[] = [];
  const started = Date.now();
  await assert.rejects(async () => {
    for await (const part of untilDeadline(stalls(), createDeadline(100))) parts.push(part);
  }, DeadlineError);
  assert.deepEqual(parts, ["The first sentence arrived."]);
  // It gave up at the deadline, not when the stalled read would have finished.
  assert.ok(Date.now() - started < 2_000);
  await sleep(10);
  assert.equal(stopped, false, "a read still pending is not waited on");
});

test("a read that fails after the deadline does not surface as an unhandled rejection", async () => {
  const unhandled: unknown[] = [];
  const record = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", record);
  try {
    const source: AsyncIterable<string> = {
      [Symbol.asyncIterator]: () => ({
        next: () =>
          new Promise<IteratorResult<string>>((_, reject) => {
            setTimeout(() => {
              reject(new Error("the stream was aborted"));
            }, 150);
          }),
      }),
    };
    await assert.rejects(async () => {
      for await (const part of untilDeadline(source, createDeadline(50))) assert.fail(`unexpected ${part}`);
    }, DeadlineError);
    await sleep(250);
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", record);
  }
});

test("nothing is read once the budget is already spent", async () => {
  const c = clock();
  const deadline = createDeadline(1_000, c.now);
  c.advance(2_000);
  let reads = 0;
  async function* counted(): AsyncGenerator<string> {
    reads += 1;
    yield "late";
  }
  await assert.rejects(async () => {
    for await (const part of untilDeadline(counted(), deadline)) assert.fail(`unexpected ${part}`);
  }, DeadlineError);
  assert.equal(reads, 0);
});
