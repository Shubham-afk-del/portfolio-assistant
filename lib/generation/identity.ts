/**
 * Does the question ask what the assistant is? Decided in code, before the
 * answer is written, so the identity answer is asked for only when it is
 * wanted.
 *
 * Until 17 Dec 2026 the system prompt told the model how to answer an
 * identity question on every turn, and small models used that answer on the
 * wrong questions: "explain me and tell me about his disertation" came back
 * opening with "I am an AI assistant that answers questions about Shubham
 * ...", from 3.5 Flash-Lite and from 3.1 Flash-Lite, even with a line saying
 * a passing "me" or "you" does not count. So the system prompt now only says
 * what the assistant is, and the scripted answer goes beside the question
 * (prompt.ts identityNote) when this check finds one, as the scope check's
 * verdict does.
 *
 * The patterns are narrow on purpose. A question this misses still reaches a
 * model that knows what it is, so a miss costs only a less scripted reply. A
 * false match puts the opener back on a question about him, which is the bug.
 */

const ADVERB = String.raw`(?:really |actually |just |even )?`;
const ARTICLE = String.raw`(?:a |an )`;
const REAL = String.raw`(?:real |actual |live )?`;
const KIND = String.raw`(?:human|person|bot|robot|chat ?bot|ai|machine|program|computer|llm|(?:large )?language model|gpt|chatgpt|gemini|claude)`;
const YOU = String.raw`(?:are|r) (?:you|u)`;
const END = String.raw`\s*[?.!]*$`;

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function patterns(name: string): RegExp[] {
  const owner = `(?:him|${escape(name.toLowerCase())})`;
  return [
    // are you a bot, are you human, are you real, are you Shubham
    new RegExp(String.raw`\b${YOU} ${ADVERB}(?:${ARTICLE}?${REAL}${KIND}|${owner}|real)\b`),
    // am I talking to a real person, am I chatting with Shubham
    new RegExp(String.raw`\bam i (?:talking|speaking|chatting) (?:to|with) (?:${ARTICLE}?${REAL}${KIND}|${owner}|someone real)\b`),
    // who are you, who am I talking to, who is this
    new RegExp(String.raw`\bwho ${YOU}\b`),
    new RegExp(String.raw`\bwho am i (?:talking|speaking|chatting)\b`),
    new RegExp(String.raw`\bwho(?: is|'s) (?:this|that|it)${END}`),
    // what are you, what kind of bot are you, which model are you
    new RegExp(String.raw`\bwhat ${YOU}(?: exactly| really| actually)?${END}`),
    new RegExp(String.raw`\bwhat (?:kind|sort|type) of (?:thing|bot|ai|assistant|program|model|tool) ${YOU}\b`),
    new RegExp(String.raw`\b(?:what|which) (?:ai|model|llm|language model|bot) ${YOU}\b`),
    // is this a bot, is this really Shubham, is it him typing
    new RegExp(String.raw`\bis (?:this|that) ${ADVERB}(?:${ARTICLE}${REAL}${KIND}|${owner})(?: himself| here| typing| replying| answering)?(?: or .*)?${END}`),
    new RegExp(String.raw`\bis it ${ADVERB}${owner}(?: himself| typing| replying| answering)?${END}`),
    new RegExp(String.raw`\bis ${escape(name.toLowerCase())} (?:himself )?(?:answering|replying|typing|responding)\b`),
  ];
}

/** True when the question asks what the assistant is: a person, a bot, or the owner himself. */
export function asksWhatYouAre(question: string, name: string): boolean {
  const text = question.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  return patterns(name).some((pattern) => pattern.test(text));
}
