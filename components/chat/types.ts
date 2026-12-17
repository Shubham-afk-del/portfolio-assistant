import type { UIMessage } from "ai";

/** Shapes of the custom parts app/api/chat/route.ts streams before the text. */

export interface TraceStage {
  id: string;
  label: string;
  ms: number;
}

export interface TracePayload {
  stages: TraceStage[];
  chunks: number;
  documents: number;
}

export interface Hit {
  id: string;
  title: string;
  docType: string;
  /** Cosine similarity to the question. The knowledge map's halos show it. */
  score: number;
  /** The reranker's grade, 0 to 1, when reranking ran. */
  relevance?: number;
  path: string;
  url?: string;
  snippet: string;
}

export interface SourcesPayload {
  hits: Hit[];
  /** The relevance gate's threshold, on the scale `scale` names. */
  threshold: number;
  /** What the gate judged: similarity, or the reranker's grade. */
  scale: "similarity" | "rerank";
}

/**
 * Sent when a model's answer broke off and the next model writes it again:
 * the text before it is dropped.
 */
export interface RestartPayload {
  /** The model that writes the answer again. */
  model: string;
  /** Why the answer before broke off. */
  reason: string;
}

/**
 * Typing the data parts is what lets a component narrow
 * `part.type === "data-trace"` to its payload instead of casting.
 */
export type AssistantMessage = UIMessage<
  unknown,
  { trace: TracePayload; sources: SourcesPayload; restart: RestartPayload }
>;

/** How many times the answer started over, so its text can be redrawn from the start each time. */
export function restartsOf(message: AssistantMessage): number {
  return message.parts.filter((part) => part.type === "data-restart").length;
}

/** The answer's text: after a restart, only what the model that started over wrote. */
export function textOf(message: AssistantMessage): string {
  const restart = message.parts.map((part) => part.type).lastIndexOf("data-restart");
  return message.parts
    .slice(restart + 1)
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}
