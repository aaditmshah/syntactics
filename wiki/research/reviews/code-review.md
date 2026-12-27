# Dialectic review: the library

> Status: everything here was run on 2026-12-27 (Node 22, 900 MB heap) unless it says otherwise. The fuzzers were throwaway scripts; seeds and counts are given, but the scripts aren't kept.
> Scope: the engine, drivers, combinators, types, package, README and SECURITY.md.

## Fixed later: a forest can be split by a re-entrant arrow

> Applied after this review, with a test and an update of the course.

**Thesis.** Parse states are persistent and nothing is shared between steps, so arrows may call the parser again.

**Antithesis.** A `collect` record outlives its step, and it stores the _current_ step in two mutable fields. If an arrow resumes an older state while that state is
already being resumed, then the inner step overwrites them. The outer step no longer recognises its own forest, and makes a second one:

```js
import { alt, begin, next, pack, pure, read } from "./src/parsers.js";

let resume = null;
const arm = (value) =>
  read(() => {
    resume?.();
    return pure(value);
  });

const { continuations } = begin(pack(alt(arm(1), arm(2))));
let calls = 0;
resume = () => {
  if ((calls += 1) === 2) next(continuations, "x");
};
next(continuations, "x").result.values;
// Two forests, [1] and [2]. It should be one forest of both.
```

With random packed grammars and a re-entrant call in a random arrow, 225 of 35,790 states differed from a fresh parse.

**Synthesis.** States are persistent between steps. Resuming a state from inside a step is safe without `pack`, and unsafe with it. Calling `begin` or `parse` from an
arrow is safe, because it makes new records. The defect is narrow: the arrow must hold a state which is being resumed.

**Proposed fix.** `entries` already is the memory of one step, so keep the forest there. The record becomes immutable, and the code gets shorter. The engine is frozen
while the course quotes it, so this isn't applied:

```diff
diff --git a/src/parsers.js b/src/parsers.js
index 2e28af8..1775f06 100644
--- a/src/parsers.js
+++ b/src/parsers.js
@@ -174,12 +174,4 @@ const apply = (application) => {
         closure = parser;
-        inputs = {
-          continuation: {
-            case: "collect",
-            continuation,
-            entries: null,
-            forest: null
-          },
-          state,
-          morphism
-        };
+        const collector = { case: "collect", continuation };
+        inputs = { continuation: collector, state, morphism };
         continue;
@@ -187,3 +179,2 @@ const apply = (application) => {
       case "collect": {
-        const collector = closure;
         const { value, state, morphism } = inputs;
@@ -192,4 +183,5 @@ const apply = (application) => {
         // even contain itself. This is a shared packed parse forest.
-        if (collector.entries === entries) {
-          collector.forest.alternatives.push(value);
+        const known = entries.get(closure);
+        if (known !== undefined) {
+          known.alternatives.push(value);
           closure = morphism;
@@ -199,5 +191,4 @@ const apply = (application) => {
         const forest = { alternatives: [value] };
-        collector.entries = entries;
-        collector.forest = forest;
-        closure = collector.continuation;
+        entries.set(closure, forest);
+        closure = closure.continuation;
         inputs = { value: forest, state, morphism };
```

With this diff all 279 tests pass at 100% coverage, and the same random test finds 0 differences in 35,790 states. The heap after 200 tokens of `S → S S | a` was the same
(110 MB). The times were too noisy to compare. When applying it, turn the reproduction into a test and update the course.

## Fixed

### `createSession`

**Thesis.** `edit` is like `splice`, and always agrees with `parse`.

**Antithesis.** A negative `deleteCount` duplicated tokens: deleting -1 tokens at 2 from `aaa` gave `aaaa`. An `interval` of 0 threw "Invalid array length" at the first edit,
1.5 reported the index 5.5, and `Infinity` reported `NaN`. A negative `start` means zero, but in `splice` it counts from the end.

**Synthesis.** A negative `deleteCount` now deletes nothing, and a bad interval throws a `RangeError` at once. The meaning of a negative `start` was already tested, so the
documentation changed instead.

### SECURITY.md: "left-recursive grammars are safe on long inputs"

**Thesis.** Left recursion takes linear time.

**Antithesis.** `many` is left-recursive and unambiguous, but copies its array after every item: 10,000, 20,000 and 40,000 items took 93, 1,378 and 7,152 ms. `fold` took 4, 15 and 19 ms.
Unambiguous palindromes are quadratic too: 1,000, 2,000 and 4,000 tokens took 67, 356 and 1,795 ms. `tokenize` with the rules `a` and `a*b` took 71, 186 and 648 ms for 500, 1,000 and 2,000 times `a`.
(One run each.)

**Synthesis.** `fold` and `operators` are linear. The page now names what isn't.

### SECURITY.md: "call `next` yourself and stop whenever you want to"

**Antithesis.** A cyclic grammar never returns from a _single_ step: `many(optional(text("a")))` runs out of memory in `begin`.

**Synthesis.** A caller can stop only between tokens. The page now recommends a separate process for untrusted grammars.

### Smaller corrections

- README: ambiguity is packed only if you use `pack`. The order of alternatives does affect the order of results.
- README: the snippets work as JavaScript, but `fix` and `read` need annotations in strict TypeScript.
- `operators`: the grammar isn't always unambiguous. With `-` in a left and a right level, `1-1` has two results.
- Engine notes: the map of a step isn't dropped when the step ends, because `reduce` refers to it. It only stops changing.

## Tried to break, and couldn't

| Claim                                                                                   | Attack                                                                                                                            |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Old states can be resumed in any order, and their forests never change                  | about 103,000 states of random packed grammars (three seeds), including nullable and cyclic ones, `pack` inside and outside `fix` |
| One entry per step is right for dynamic parsers and re-entrant `parse`                  | `some` made in an arrow under left recursion; an arrow which parses with its own grammar, two levels deep                         |
| An exception leaves states usable                                                       | an arrow under `pack` which throws, then resuming                                                                                 |
| `createSession` agrees with `parse`                                                     | 240,000 random edits, 8 grammars, intervals 1 to 5; rejected, trailing, incomplete and packed states                              |
| `parseTolerantly` with limit 0 is `parse`; otherwise it's `parse` of the tokens it kept | 30,000 random strings                                                                                                             |
| Offsets                                                                                 | emoji, lone surrogates, arrays, empty input; a generator is closed after an early rejection                                       |
| `tokenize` is longest match, and empty matches never loop                               | 20,000 strings against sticky regular expressions; `pure`, `fail` and no rules at all                                             |
| `operators` equals the grammar written by hand                                          | 24,000 inputs, 4,000 random tables of 1 to 4 levels                                                                               |
| Nesting doesn't use the JavaScript stack                                                | 200,000 nested parentheses                                                                                                        |
| Types infer without annotations for the combinators, `pack`, `tokenize` and `operators` | 12 exact type equalities and 3 expected errors, compiled with `--strict`                                                          |
| README snippets, including the 680,425,371,729,975,800,390 trees                        | ran each one, with helpers for the names it assumes                                                                               |
| The package works in ESM, CommonJS and TypeScript                                       | `yarn build` and `yarn test:package`; listed the files of the tarball                                                             |

`pack` followed by `bind` sees a forest before it is complete (one alternative of two). That is documented, so it's a limitation and not a defect.

## Not checked

The sources behind the README's links weren't opened, because the hosts were blocked. _Later:_ all of them were read. Claessen's paper supports "parallel parsing without backtracking", and calls itself efficient only for "almost deterministic" grammars. LogicT is about representing a search and not about parsing, so the README no longer cites it as a strategy for parallel parsing. See the [bibliography](../bibliography.md#cited-by-the-readme).
