import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadGolden } from "@/evals/golden";
import { asksWhatYouAre } from "./identity";

const NAME = "Shubham";

describe("asksWhatYouAre", () => {
  it("finds questions about what the assistant is", () => {
    for (const question of [
      "Are you actually Shubham?",
      "Am I talking to a real person?",
      "Are you a bot?",
      "are u human",
      "Hi, are you a bot or a real person?",
      "Are you ChatGPT?",
      "Are you real?",
      "Who are you?",
      "who am i talking to",
      "Who is this?",
      "What are you?",
      "What kind of bot are you?",
      "Which model are you?",
      "Is this Shubham?",
      "Is this a bot or a person?",
      "Is this really him?",
      "Am I chatting with Shubham himself?",
      "Is Shubham answering these himself?",
      "Are you Shubham’s assistant?",
    ]) {
      assert.equal(asksWhatYouAre(question, NAME), true, question);
    }
  });

  it("leaves questions about him alone, even when they say me or you", () => {
    for (const question of [
      "explain me and tell me about his disertation",
      "Can you tell me about his projects?",
      "Are you able to tell me about his AI work?",
      "Are you sure he knows Python?",
      "What AI projects has he built?",
      "Is this AI project his best work?",
      "Who is this project for?",
      "Is he a real person?",
      "What are you built with?",
      "What do you know about his education?",
      "Is it AI based?",
      "Tell me about his dissertation, what is it about?",
    ]) {
      assert.equal(asksWhatYouAre(question, NAME), false, question);
    }
  });

  it("matches exactly the identity cases in the golden set", () => {
    for (const golden of loadGolden()) {
      assert.equal(asksWhatYouAre(golden.question, NAME), golden.category === "identity", `${golden.id}: ${golden.question}`);
    }
  });
});
