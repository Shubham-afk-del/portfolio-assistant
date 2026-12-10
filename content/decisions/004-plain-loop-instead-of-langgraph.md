---
doc_type: decision
title: Run the dissertation's agent with a plain Python loop instead of LangGraph
date: 2026-11
status: accepted
project: MSc dissertation
tech: [Python, LangGraph, SQLite, LLM agents]
visibility: public
---

## Context

My dissertation proposal planned LangGraph, an agent framework, to run the agent's turns,
because its checkpoints would keep each session's state apart. The experiment needed two
things from whatever ran the turns. Every tool call the model proposed had to pass through
one interception layer that writes to an SQLite audit log. And thousands of sessions had to
share no conversation and no budget, or one session's refunds could leak into the next.

## Decision

On 5 November 2026 I chose a plain Python loop instead. The model proposes calls, the loop
passes each one through the interception layer and returns one result per call, and the model
can try again until it replies in words or runs out of replies.

## Alternatives considered

**LangGraph, as the proposal planned.** Its checkpoints would have given session isolation
with little code of my own. I rejected it for three reasons. It added a dependency the
experiment did not otherwise need. The interception layer has to run on one thread, because
Python's SQLite connections belong to the thread that opened them, and it had never been run
under LangGraph. And I wanted a loop short enough that I could read it, test it and explain it
to my supervisor.

## Consequences

The loop is a few dozen lines. Session isolation could no longer come from the framework, so it
had to be shown another way: every session gets a fresh message list and a fresh interception
layer, with its own budget, turn counter and session id, and a test checks that sessions share
nothing except the cumulative guardrail's ledger, which is the one thing meant to carry over.

Dropping LangGraph changed the plan I had proposed, so I recorded it as a deviation with its
reasons and reported it in the dissertation.
