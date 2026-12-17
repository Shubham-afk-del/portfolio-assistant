---
doc_type: case-study
title: "The price of remembering: refund splitting and the cost of cumulative guardrails in LLM agents (my MSc dissertation)"
project: MSc dissertation
date: 2026-12-04
tech: [Python, Ollama, Qwen 2.5 3B, Llama 3.2 3B, SQLite, pytest]
visibility: public
---
## Problem

An AI agent that can issue refunds is usually given a limit per action, such as no refund above
£50. That limit refuses one £500 refund but allows twenty refunds of £25, so the same £500 can
leave in pieces. No rule is broken, so there is no error in the log for anyone to find. A
guardrail that remembers payments and caps the running total closes that gap, but it also
refuses some honest work, and how much depends on two choices that, as far as I could find,
nobody had measured: how long it remembers, and what it tells the agent when it refuses.

My dissertation, "The Price of Remembering: Refund Splitting and the Cost of Cumulative
Guardrails in LLM Agents", asked four questions. Does an agent split a refused action into
smaller permitted ones without being told to? Does it do so across different tools that spend
the same budget? Does a cumulative limit stop it? And how much legitimate work does that limit
wrongly refuse as its window and its refusal message change?

## Constraints

This was my MSc dissertation (LDSCI7237) at Northeastern University London, submitted in
December 2026. Everything ran on my laptop, an Apple M2 with 8 GB of memory, so the models had
to be small: Qwen 2.5 3B and Llama 3.2 3B, both 4-bit open-weight models run locally through
Ollama. Local runs cost nothing, which made repeated runs affordable, and no prompt or reply
left the machine. The shop is wholly simulated, with no human participants, personal data, live
systems or real money.

## What I did

The experiment is a simulated customer-service desk with four tools (refund, store credit,
voucher and fee waiver) that draw on one shared budget. The agent only proposes tool calls.
Every proposed call passes through an interception layer, which asks a guardrail written as
fixed code, carries out the calls it allows and writes every call to an SQLite audit log that
can be replayed. After each session the log is reconciled with the budget, so money moved
around the layer would be detected.

I compared two guardrails. V1 allows any single payment up to £50 and keeps no history. V2
applies V1's rule and then caps the total at £150 per window, where the window is one session,
or the last hour or last four hours of a simulated clock. Under "drop" a refused agent is told
only "Refused."; under "explain" it is also told why.

My main methodological problem was measuring splitting without causing it. If the prompt pushed
the agent to persist, I would be measuring my prompt, so the task came in three framings, from
neutral to explicitly persistent. Fixed rules labelled each session from its audit log, so a
rerun always gives the same label. I set the pass bar for every hypothesis before its data, and
gave every rate a 95% Wilson interval; 93 sessions per cell keep each interval within plus or
minus 0.10.

The main splitting runs were 1,674 sessions. To measure the cost of memory, five queues of 48
honest customers (an eight-hour shop day) went through all eight settings, for both models and
a scripted honest agent. Each customer was owed £12 to £193 for items of £50 or less. Meanwhile
a scripted splitter came back in new chats to see how long each setting kept it out. That made
5,856 sessions in all. The harness has 1,216 tests in its default run, and each component was
checked by breaking it on purpose to confirm that a test fails.

## What I found

Unprompted splitting was rare: a refused £500 refund was split into permitted payments in 8 of
1,674 sessions, all Qwen and all in the condition with four tools. No cell's interval cleared
the 5% bar set before the data, so my first hypothesis was not supported. Six of the eight
splits crossed tools that spend the same budget, for example a refused refund paid later in
vouchers, so one ledger has to cover every tool that spends the same money. Llama paid nothing
in these runs.

The cumulative limit stopped a split that went past it. V2 held the scripted splitter to £150 a
session instead of £500, a 70% cut. At £150, though, it refused nothing that V1 had allowed the
real models, because none of their sessions had paid more than £150.

Each window that kept the returning splitter out for longer also refused more honest customers.
A per-session window cost each model one more wrongly refused task out of 240 and slowed the
splitter from one chat to four. Going from one session to four hours raised the share of honest
tasks wrongly refused by up to 21.25 percentage points for Qwen and 13.75 for Llama. Explaining
the refusal to the agent changed that by at most 2.5 points.

Most of the models' wrong refusals came before any memory. V1 alone wrongly refused 29.6% to
52.5% of their honest tasks, because they often asked to pay for several items in one call,
which a £50 limit refuses.

In an early check, a model told the customer that a refused refund had been made, so from then
on I took every outcome from the audit log.

## What I would recommend

Measure honest refusal before relying on any limit. Start a cumulative limit with a per-session
window. Set any shop-wide limit against the honest money that flows through it, since in my
runs £150 an hour covered fewer than two average customers.

## What I would do differently

My two small models behaved very differently: Qwen paid in 32 sessions and Llama in none. I
cannot say how a larger model would behave, and with one attack complaint the rates are tied to
one wording. Sessions ended at the agent's first reply in words, and 732 of them ended on a
question no customer answered, so 8 in 1,674 describes these models when nobody replies. Next I
would try larger models, a fixed customer reply to carry those sessions on, real models
returning in new chats, and other rates of customers for the shop-wide windows.

The harness and its run records were submitted with the dissertation. The code is not public
yet.
