# Review of the course

> Status: 2026-12-27. Every line of chapters 0 to 14 and of the glossary was read in one full pass, asking the learner's and the sceptic's questions together. The doubtful places were read again and run, against `src/parsers.js` and v1.0.1.
> The reviewer is a language model that had not written the course. That is no substitute for a real beginner. **Run** means that code was run for this review.
> All the fixes below are in the pages.

## The hard chapters

**Chapter 7, scopes.**
_Thesis:_ scopes repair exceptions and nested parses, so they must be learnt in the form that v1.0.1 has.
_Antithesis:_ two ideas arrive together: "a new office for each visitor", and "make the desks one at a time". Only the first repairs anything. Calling chapter 6's `fix` once per outside visitor is enough. Run: the same results as `07-scopes.mjs` in 4,719 random cases, and both failures are gone. The picture also misled, because two "offices" shared a desk.
_Synthesis:_ step 1 is now those six lines. Step 2 is the library's way, needed only for chapter 9. A scope is described as a list of directions to desks.

**Chapter 4, continuations.**
_Thesis:_ unfolding `ab(C0)` by hand carries the reader through.
_Antithesis:_ it stops before the tray. Then the reader is told that nothing is returned, while every function returns the tray.
_Synthesis:_ the page says that the value goes forward and the tray comes back. The exercise has a second unfolding, with trays. The example's parameter `next` is now `k`, because `next` is also the loudspeaker.

**Chapter 9, `rec` and `tie`.**
_Thesis:_ chapter 9 is chapter 8, written with records.
_Antithesis:_ it isn't quite, line by line: `tie` captured `own` and `rec`, and the records hold `states`, `key` and `continuation`. A careful reader would think that they had made a mistake. "Only here are old objects changed" was wrong, since desks are changed too. And nothing showed `rec.value` changing its meaning.
_Synthesis:_ the differences are named, the claim is corrected, and a table follows `rec` and the desk through the four turns that change them.

## Motivation

**Chapter 2 to 3.**
_Thesis:_ the parser "doesn't know what a place is", so we take the text away.
_Antithesis:_ the reader has just seen the place in the _Input_ column of the trace. Comparing the rest of the text would find the loop.
_Synthesis:_ noticing is easy. The trouble is what to _return_, when no answer is known yet. The page now says so, and mentions the parsers that start from an empty answer and repeat.

## Wrong or misleading claims

| Chapter  | The page said                                                          | What is true                                                                                |
| -------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 5        | There is no loop in the grammar                                        | The grammar is recursive. We never _wrote_ a loop                                           |
| 6        | A value found after a token never comes too early                      | Only if the search began earlier. A search that starts there needs its own shelf            |
| 6        | The flaw lasted "until version 1.0.1"                                  | v1.0.1 has it too                                                                           |
| 8        | Every call becomes a tail call                                         | Every call that passes the tray. `arrow(value)` isn't one                                   |
| 8        | Some languages promise to remove tail calls                            | So does the JavaScript standard, since 2015. Node doesn't do it (recalled)                  |
| 9        | `sumD` and `applyK` call each other                                    | `applyK` never calls `sumD`. What matters is that both are known                            |
| 12       | A rejected token is at `index - 1`                                     | Not if the parser fails before any token. Run: `report(fail("x"), "")` threw a `RangeError` |
| 13       | The second arrow of `E + T` runs after `+`, shown beside `E → E + • T` | While it waits, it is `E → E • + T`. The third arrow is the item that was shown             |
| 14       | A budget needs only `fix` outside of arrows                            | A plain recursive arrow loops as well. All repetition has to go through one `fix`           |
| Glossary | Every term is used in the course                                       | "Context-free" and "online" are not                                                         |

## Found in the engine

_(Fixed since.)_ `collect` isn't re-entrant. If an arrow continues an older state of the same parse during a step, one forest becomes two. Run: [`pack-reentrancy.mjs`](../probes/pack-reentrancy.mjs). No tree was lost. It is in the [engine notes](../engine-notes.md#pack-a-shared-packed-parse-forest) and in chapter 14. The engine wasn't changed.

## What held

The traces of chapters 0, 1, 3, 5, 9, 10 and 13 are right. So is the argument of chapter 10 that everybody gets every value exactly once: a value goes on display in the same turn in which it is given to the sheet, so no visitor can come in between. The number of turns in chapter 11 fits cubic growth.

## What remains

- No beginner has read it.
- Chapter 9 is still the longest by far. A real reader should decide whether to split it after step 3.
- The dates and authors in chapter 14 were compared with the [bibliography](../bibliography.md), and not with the papers.
