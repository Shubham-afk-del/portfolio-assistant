import assert from "node:assert/strict";
import { test } from "node:test";
import { readStream } from "./gemini";
import { ProviderError } from "./types";

/** A server-sent event as Google sends one, CRLF line ends included. */
function event(text: string, finishReason?: string): string {
  const candidate = { content: { parts: [{ text }] }, ...(finishReason === undefined ? {} : { finishReason }) };
  return `data: ${JSON.stringify({ candidates: [candidate] })}\r\n\r\n`;
}

async function read(body: string): Promise<string[]> {
  const parts: string[] = [];
  for await (const part of readStream(new Response(body))) parts.push(part);
  return parts;
}

test("a complete answer ends with a finish reason and reads whole", async () => {
  assert.deepEqual(await read(event("Hello, ") + event("recruiter.", "STOP")), ["Hello, ", "recruiter."]);
});

test("a stream that closes without a finish reason was cut, and says so", async () => {
  const parts: string[] = [];
  await assert.rejects(
    async () => {
      for await (const part of readStream(new Response(event("Half an ") + event("answer")))) parts.push(part);
    },
    (error: unknown) => error instanceof ProviderError && /without a finish reason/.test(error.message),
  );
  // What did arrive was still passed on, so the route can show it before its cut-off note.
  assert.deepEqual(parts, ["Half an ", "answer"]);
});

test("a last event with no blank line after it still counts", async () => {
  const body = event("Hello, ") + event("recruiter.", "STOP").trimEnd();
  assert.deepEqual(await read(body), ["Hello, ", "recruiter."]);
});

test("an answer clipped at the token limit is still usable", async () => {
  assert.deepEqual(await read(event("A long answer", "MAX_TOKENS")), ["A long answer"]);
});

test("a safety stop is an error, not an answer", async () => {
  await assert.rejects(read(event("Some text", "SAFETY")), /gemini stopped the answer: SAFETY/);
});

test("a connection that drops mid-answer says how far the answer got", async () => {
  let pulls = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      pulls += 1;
      if (pulls === 1) {
        controller.enqueue(new TextEncoder().encode(event("Some text")));
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
      controller.error(new TypeError("terminated"));
    },
  });
  const parts: string[] = [];
  await assert.rejects(
    (async () => {
      for await (const part of readStream(new Response(body))) parts.push(part);
    })(),
    (error: unknown) => error instanceof ProviderError && /dropped after 9 characters: TypeError: terminated/.test(error.message),
  );
  assert.deepEqual(parts, ["Some text"]);
});
