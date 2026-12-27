# The list that closed too early

_2026-12-27_

Syntactics 1.0.1 had three tests, 100% coverage and a promise: it parses all context-free languages. The promise was wrong, and one design decision explains why.

## How it handled left recursion

A rule such as `E → E + 1` begins with itself. A naive parser calls `E`, which calls `E`, for ever. Syntactics has a neat answer. The first time you ask for `E`, it runs the
rule. If you ask again _while that rule is being explored_, it doesn't run anything. It writes your name on a list of those waiting for an `E`. When an `E` turns up,
everyone on the list gets it, including the rule itself. That is how the loop turns.

When the exploration ends, the list is closed.

## Three bugs, one cause

**It could take exponential time.** Take `X → Y | Y + X`, where `Y` is `a` or a parenthesised `X`. The two alternatives ask for `Y` one after the other. By the second request, the list
has been closed, so the rule runs again. Each `(` in the input doubles the work:

| Opening parentheses | Threads in 1.0.1 | Threads now |
| ------------------- | ---------------- | ----------- |
| 2                   | 16               | 2           |
| 8                   | 1,024            | 2           |
| 14                  | 65,536           | 2           |

**It could run for ever.** `A → ε | A A x` is a harmless grammar. But the empty `A` is delivered after the list has closed, so the second `A` looks new. Its own
empty value restarts the process.

**It could remember an accident.** If your code threw an exception during the exploration, the list was never closed. Resume from that state later, and new
requests joined a list nobody was serving. Valid input was silently rejected.

## The fix

Keep the list open until the next token arrives. If you come late, you join the list and are handed the empty values you missed. The lists live in a map which is created for
one step and then dropped, so an accident can't leak. The new code is shorter than the old.

Mark Johnson described this kind of memoisation in 1995. We found our way there by breaking things.

## What it made possible

Once a rule runs exactly once per position, its continuation _identifies_ a place: this rule, starting here. If two values arrive there in the same step, they're two
readings of the same text. So keep the first, and file the others beside it. That's all `pack` is.

There are 680,425,371,729,975,800,390 ways to split forty letters into a binary tree. Listing them isn't an option. `pack` returns one compact value which holds
them all. Grammars which define a rule as itself, which used to exhaust the memory, now finish.

## What we learned

Coverage said 100%. It measures which lines ran, not which grammars. The bugs fell to a different kind of test: generate thousands of random grammars, parse with the engine, and
compare with the slowest and most obvious program that could possibly give the answer. That program knows nothing about continuations, and that is why it can be trusted.

Try it: `node wiki/research/probes/hostile-input.mjs`. The details are in the [engine notes](../research/engine-notes.md).
