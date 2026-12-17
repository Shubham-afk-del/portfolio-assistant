import assert from "node:assert/strict";
import { test } from "node:test";
import { createDeadline, DeadlineError, type Deadline } from "@/lib/guards/deadline";
import { restartingAnswer, type AnswerEvent } from "./index";
import { ProviderError } from "./types";

const A = { model: "model-a", thinking: "minimal" };
const B = { model: "model-b", thinking: "minimal" };
const C = { model: "model-c", thinking: "minimal" };

const cut = (): ProviderError =>
  new ProviderError("gemini stream ended without a finish reason after 40 characters", 502, false);
const busy = (): ProviderError => new ProviderError("gemini 503: high demand", 503, true);

async function* words(...pieces: string[]): AsyncGenerator<string> {
  for (const piece of pieces) yield piece;
}

async function* breaksAfter(pieces: string[], error: Error): AsyncGenerator<string> {
  for (const piece of pieces) yield piece;
  throw error;
}

async function* stalls(first: string): AsyncGenerator<string> {
  yield first;
  await new Promise(() => undefined);
}

/** Starts each model with what the test gives it, and records which were started. */
function starter(plan: Record<string, () => AsyncIterable<string> | Error>) {
  const started: string[] = [];
  const start = (model: { model: string }): Promise<AsyncIterable<string>> => {
    started.push(model.model);
    const made = plan[model.model]?.();
    if (made === undefined) return Promise.reject(new Error(`no plan for ${model.model}`));
    return made instanceof Error ? Promise.reject(made) : Promise.resolve(made);
  };
  return { start, started };
}

async function collect(events: AsyncIterable<AnswerEvent>): Promise<{ events: AnswerEvent[]; error?: unknown }> {
  const seen: AnswerEvent[] = [];
  try {
    for await (const event of events) seen.push(event);
    return { events: seen };
  } catch (error) {
    return { events: seen, error };
  }
}

/** What the page shows: the text after the last restart. */
function shown(events: AnswerEvent[]): string {
  const restart = events.map((event) => event.type).lastIndexOf("restart");
  return events
    .slice(restart + 1)
    .map((event) => (event.type === "text" ? event.text : ""))
    .join("");
}

test("an answer that breaks off is written again in full by the next model", async () => {
  const { start, started } = starter({
    "model-a": () => breaksAfter(["His dissertation, ", 'titled "The Price of Re'], cut()),
    "model-b": () => words("His dissertation ", "is about refund splitting."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.equal(error, undefined);
  assert.deepEqual(started, ["model-a", "model-b"]);
  assert.deepEqual(
    events.map((event) => event.type),
    ["text", "text", "restart", "text", "text"],
  );
  const restart = events[2];
  assert.ok(restart?.type === "restart");
  assert.equal(restart.model, "model-b");
  assert.match(restart.reason, /without a finish reason/);
  assert.equal(shown(events), "His dissertation is about refund splitting.");
});

test("a stream that breaks before any words moves on without a restart", async () => {
  const { start } = starter({
    "model-a": () => breaksAfter([], cut()),
    "model-b": () => words("A whole answer."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.equal(error, undefined);
  assert.deepEqual(events, [{ type: "text", text: "A whole answer." }]);
});

test("a model that cannot start is skipped", async () => {
  const { start, started } = starter({
    "model-a": () => busy(),
    "model-b": () => words("A whole answer."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.equal(error, undefined);
  assert.deepEqual(started, ["model-a", "model-b"]);
  assert.equal(shown(events), "A whole answer.");
});

test("a second break is restarted again, from the latest text", async () => {
  const { start } = starter({
    "model-a": () => breaksAfter(["First try"], cut()),
    "model-b": () => breaksAfter(["Second try"], new ProviderError("gemini stopped the answer: OTHER, after 10 characters", 502, false)),
    "model-c": () => words("Third and whole."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.equal(error, undefined);
  const restarts = events.filter((event) => event.type === "restart");
  assert.equal(restarts.length, 2);
  assert.match(restarts[1]?.type === "restart" ? restarts[1].reason : "", /OTHER/);
  assert.equal(shown(events), "Third and whole.");
});

test("if no other model answers, the broken text stays and the error reaches the route", async () => {
  const { start } = starter({
    "model-a": () => breaksAfter(["Half an"], cut()),
    "model-b": () => busy(),
    "model-c": () => breaksAfter([], cut()),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.ok(error instanceof ProviderError);
  // No restart was sent, so the page keeps "Half an" and the route adds its cut-off notice.
  assert.deepEqual(events, [{ type: "text", text: "Half an" }]);
});

test("running out of time ends the answer and starts no other model", async () => {
  const end = Date.now() + 80;
  // Room to start a model, but only 80 ms left for the answer itself.
  const deadline: Deadline = { remaining: () => Math.max(0, end - Date.now()), allow: (capMs) => capMs };
  const { start, started } = starter({
    "model-a": () => stalls("Half"),
    "model-b": () => words("Never asked."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, deadline));

  assert.ok(error instanceof DeadlineError);
  assert.deepEqual(started, ["model-a"]);
  assert.deepEqual(events, [{ type: "text", text: "Half" }]);
});

test("a refusal not worth another model reaches the route at once", async () => {
  const { start, started } = starter({
    "model-a": () => new ProviderError("gemini 400: bad request", 400, false),
    "model-b": () => words("Never asked."),
  });
  const { events, error } = await collect(restartingAnswer([A, B, C], start, createDeadline(30_000)));

  assert.ok(error instanceof ProviderError);
  assert.equal(error.status, 400);
  assert.deepEqual(started, ["model-a"]);
  assert.deepEqual(events, []);
});
