# Performance profile of the engine

Where the time goes, what could be done about it, and one patch which was verified but **not applied**. All the numbers were measured on 2026-12-27 on the machine described in the
[benchmarks](../reference/benchmarks.md), which was shared and noisy. The experiments ran in a scratch copy; `src/` wasn't changed.

## Where the time goes

`node --cpu-prof` while parsing 64 thousand characters of JSON with `src/json.ts` for 8 seconds. Self time:

| Share | Where                                                                    |
| ----: | ------------------------------------------------------------------------ |
|   65% | the interpreter: `apply` (38%) and the copy inlined in `next` (27%)      |
|    8% | the closures which `map` creates (7%) and `iterate` (1.5%)               |
|    6% | garbage collection                                                       |
|  rest | the grammar: arrows, `fail` records, `concat` and the nonterminal bodies |

Within the lines of `apply` itself, **39% of the samples are on the two lines which read `closure.case`** (`while` and `switch`). There are more than ten kinds of records with different hidden classes, so
that property access is megamorphic, and it happens twice per step. The next largest lines are the allocations of `inputs`.

The amount of work, counted with an instrumented copy of the patched engine, in steps per character:

| Input         | Steps | Suspended reads resumed | Of those, reads which fail |
| ------------- | ----: | ----------------------: | -------------------------: |
| JSON, pretty  |  35.2 |                     4.5 |                        3.4 |
| JSON, compact |  33.8 |                     4.0 |                        2.9 |
| Arithmetic    |  28.1 |                     3.3 |                        2.3 |

So about three quarters of the reads are alternatives which die on the next character. That is the price of following all the alternatives without a lexer. In particular, every space before a value offers
every kind of value again.

## Ranked optimisations

Median milliseconds [quartiles] on 8 thousand characters, from one interleaved run. Rows 2 to 5 are cumulative, and the first two rows are alternatives for the same base.

| Engine                                                       |              JSON |        Arithmetic |
| ------------------------------------------------------------ | ----------------: | ----------------: |
| current                                                      | 13.8 [12.8, 16.4] | 10.5 [10.0, 13.0] |
| only a lazy `entries` map                                    | 13.5 [12.7, 16.8] | 10.2 [9.89, 12.8] |
| (1) registers instead of `inputs` and `state` records        | 10.8 [9.96, 14.1] | 8.19 [7.54, 10.2] |
| (2) and run the first branch without a `run`/`resume` record | 10.1 [9.42, 12.7] | 7.49 [6.94, 8.84] |
| (3) and a lazy `entries` map                                 | 9.41 [8.83, 12.3] | 7.77 [7.18, 9.53] |
| (4) and `map` as a case of the engine                        | 9.08 [7.38, 10.4] | 5.73 [5.19, 7.26] |
| (5) and one dispatch per step                                | 7.46 [6.91, 9.04] | 5.55 [4.98, 6.40] |
| (5) as tidied up in the patch below                          | 7.74 [6.90, 9.63] | 5.03 [4.88, 6.46] |

The null experiment, i.e. the same engine twice, showed differences of up to 9% between medians. Single steps near that size aren't proven; the total is.

| Rank | Optimisation                             | Estimate                   | Verdict                                                                                                                   |
| ---: | ---------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
|    1 | Registers                                | about 20% less time        | In the patch. The state is threaded linearly through all branches, so it never needs more than one version                |
|    2 | `map` as a case                          | 4 to 26% less              | In the patch. No closure per argument                                                                                     |
|    3 | One dispatch per step                    | 3 to 18% less              | In the patch. `identity` becomes a case which returns                                                                     |
|    4 | First branch without a record            | about 7% less, unproven    | In the patch, because it's free                                                                                           |
|    5 | Left-factor `value` in `json.ts` by hand | 13 to 18% less             | One `read` which looks at the character, instead of an `alt` of literals. Values checked. It makes the example less clear |
|    6 | Lazy `entries` map                       | within the noise           | In the patch, but not important                                                                                           |
|    7 | Integer tags instead of strings          | within the noise           | Rejected. It costs readability                                                                                            |
|    8 | One hidden class for all the records     | within the noise after (5) | Rejected. Fields would lose their names                                                                                   |

Outside of the engine:

- **Use a lexer.** On the current engine it's 5 to 6 times faster on JSON and about 2 times on arithmetic. Nothing above comes close.
- **Don't copy arrays per element.** Collecting the elements of `src/json.ts` in a linked list and building the array once took 103 to 139 ms for 16,000 elements, instead of 648 to 802 ms. The same applies to
  `many` and `separatedBy` in `src/combinators.ts`, which weren't measured.

Not tried: shortening completion chains (Leo 1991), which would make right recursion linear but wouldn't help JSON, and choosing alternatives by the first token, which needs reads to declare what they accept.

## The verified patch

Items 1 to 4 and 6. The time relative to the current engine, as the ratio of the medians in three separate runs and three sizes:

| Task       | 1 thousand chars | 8 thousand chars | 64 thousand chars |
| ---------- | ---------------: | ---------------: | ----------------: |
| JSON       | 0.50, 0.53, 0.54 | 0.55, 0.55, 0.56 |  0.54, 0.62, 0.55 |
| Arithmetic | 0.53, 0.52, 0.53 | 0.47, 0.51, 0.48 |  0.49, 0.66, 0.52 |

That is 1.5 to 2.1 times faster, and usually 1.8 to 2 times. In a run with only three contenders, it was faster than Nearley without a lexer: 6.64 [6.30, 6.96] against 8.50 [8.25, 8.81] ms on JSON, and 4.80 [4.67, 5.02] against 8.12 [7.84, 9.15] ms on arithmetic.
It would still be tens of times slower than Chevrotain, and about 20 times slower than Peggy. The complexity doesn't change: everything quadratic or exponential stays so.

**Evidence that it's equivalent**

- An adapted differential test found no mismatch with the current engine in about 1.39 million parse states (4 seeds, 12,800 to 15,400 distinct grammars each). It's stricter than the original: the values and the errors must
  be equal _in the same order_. It also mixes `map` with chains of `bind`, and adds empty alternatives. The patched engine never exceeded the step budget where the current one didn't.
- It passes the unit tests, the type check, the linter and [exception-safety](probes/exception-safety.mjs). Two more tests, included below, bring the coverage back to 100%.
- `begin`, `next` and the parsers keep their interface. The records are opaque in `parsers.d.ts`, but code which inspects them would see that `map` now returns `{ case: "map" }` and not `bind`.

If it's applied, update the table of constructors in the [engine notes](engine-notes.md), and make the budget of `probes/differential.mjs` match the new loop. It injects its step counter by replacing
`while (closure.case !== "identity") {`, which no longer exists, so without that change divergence would hang the test instead of being reported.

## The differential test repeats itself

A finding on the way. `probes/differential.mjs` computes `seed * 1103515245` with ordinary numbers, which exceeds 2^53 and loses the low bits. **Every seed that was tried (8) falls into the same cycle of 10,466 numbers.**
Seeds 1 to 4 generated 12 to 14 thousand grammars each, but only 274 to 418 distinct ones. So the evidence in the engine notes, "about 687,000 parse states", is mostly repetition.

With `Math.imul(seed, 1103515245)` instead there was no repetition within 3 million numbers. The test was repeated that way, v1.0.1 against the current engine: **still no mismatch**, in 321,592 states (seeds 1 to 4, 3,691 to 6,195
distinct grammars each). The conclusion of the engine notes stands, but the probe should get that fix.

## Diff

```diff
diff --git a/src/parsers.js b/src/parsers.js
index 5dac4f6..18f316a 100644
--- a/src/parsers.js
+++ b/src/parsers.js
@@ -2,20 +2,7 @@ const pure = (value) => ({ case: "pure", value });

 const bind = (parser, arrow) => ({ case: "bind", parser, arrow });

-const map = (morphism, ...parsers) => {
-  const iterate = (tail, index) => {
-    let { length } = parsers;
-    if (index < length)
-      return bind(parsers[index], (head) => iterate({ head, tail }, index + 1));
-    // eslint-disable-next-line unicorn/no-new-array -- performance optimization
-    const results = new Array(length);
-    for (let list = tail; list !== null; list = list.tail)
-      results[(length -= 1)] = list.head;
-    return pure(morphism(...results));
-  };
-
-  return iterate(null, 0);
-};
+const map = (morphism, ...parsers) => ({ case: "map", morphism, parsers });

 const alt = (...parsers) => ({ case: "alt", parsers });

@@ -32,207 +19,203 @@ const fix = (combinators) => {
   return parsers;
 };

+const cons = { case: "cons" };
+
+const identity = { case: "identity" };
+
 // The interpreter is a parser written in continuation-passing style and then
-// defunctionalized: `closure` is the function being called, and `inputs` are its
-// arguments. See wiki/research/engine-notes.md for the version with functions.
+// defunctionalized: `closure` is the function being called, and the variables
+// below are the registers which hold its arguments. See
+// wiki/research/engine-notes.md for the version with functions.
 // - `continuation` says what to do with a value.
 // - `morphism` says what to do after this branch, i.e. the next alternative.
-// - `state` accumulates the results and the suspended reads of this position.
-const apply = (application) => {
-  let { closure, inputs } = application;
+// - `success`, `results` and `continuations` accumulate the results and the
+//   suspended reads of this position. They're threaded through every branch, so
+//   there's never more than one version of them.
+const apply = (application, argument, final) => {
+  let closure = application;
+  let value = argument;
+  let continuation = final;
+  let morphism = identity;
+  let success = false;
+  let results = null;
+  let continuations = null;

   // The nonterminals entered during this step, i.e. at this input position. This
   // is the closure of an LR item set. It's local to the step. Hence, parse states
   // are persistent, and an exception thrown by an arrow can't corrupt them.
-  const entries = new Map();
+  let entries = null;

-  while (closure.case !== "identity") {
+  for (;;) {
     switch (closure.case) {
       case "pure": {
-        const { value } = closure;
-        const { continuation, state, morphism } = inputs;
+        ({ value } = closure);
         closure = continuation;
-        inputs = { value, state, morphism };
         continue;
       }
       case "bind": {
-        const { parser, arrow } = closure;
-        const { continuation, state, morphism } = inputs;
-        closure = parser;
-        inputs = {
-          continuation: { case: "compose", arrow, continuation },
-          state,
-          morphism
+        continuation = { case: "compose", arrow: closure.arrow, continuation };
+        closure = closure.parser;
+        continue;
+      }
+      case "map": {
+        if (closure.parsers.length === 0) {
+          value = closure.morphism();
+          closure = continuation;
+          continue;
+        }
+        continuation = {
+          case: "item",
+          parser: closure,
+          index: 0,
+          values: null,
+          continuation
         };
+        [closure] = closure.parsers;
+        continue;
+      }
+      case "item": {
+        const { parser, index, values } = closure;
+        const { parsers } = parser;
+        ({ continuation } = closure);
+        if (index + 1 < parsers.length) {
+          continuation = {
+            case: "item",
+            parser,
+            index: index + 1,
+            values: { head: value, tail: values },
+            continuation
+          };
+          closure = parsers[index + 1];
+          continue;
+        }
+        // eslint-disable-next-line unicorn/no-new-array -- performance optimization
+        const items = new Array(parsers.length);
+        items[index] = value;
+        let position = index;
+        for (let list = values; list !== null; list = list.tail)
+          items[(position -= 1)] = list.head;
+        value = parser.morphism(...items);
+        closure = continuation;
         continue;
       }
       case "compose": {
-        const { arrow, continuation } = closure;
-        const { value, state, morphism } = inputs;
-        closure = arrow(value);
-        inputs = { continuation, state, morphism };
+        ({ continuation } = closure);
+        closure = closure.arrow(value);
         continue;
       }
       case "alt": {
         const { parsers } = closure;
-        const { continuation, state, morphism } = inputs;
-        closure = morphism;
-        for (const parser of parsers)
-          closure = { case: "run", parser, continuation, morphism: closure };
-        inputs = { state };
+        const last = parsers.length - 1;
+        if (last < 0) {
+          closure = morphism;
+          continue;
+        }
+        for (let index = 0; index < last; index += 1)
+          morphism = {
+            case: "run",
+            parser: parsers[index],
+            continuation,
+            morphism
+          };
+        closure = parsers[last];
         continue;
       }
       case "run": {
-        const { parser, continuation, morphism } = closure;
-        const { state } = inputs;
-        closure = parser;
-        inputs = { continuation, state, morphism };
+        ({ continuation, morphism } = closure);
+        closure = closure.parser;
         continue;
       }
       case "fail": {
-        const { error } = closure;
-        const {
-          state: { result, continuations },
-          morphism
-        } = inputs;
+        if (!success) results = { head: closure.error, tail: results };
         closure = morphism;
-        inputs = {
-          state: {
-            result: result.success
-              ? result
-              : {
-                  success: false,
-                  errors: { head: error, tail: result.errors }
-                },
-            continuations
-          }
-        };
         continue;
       }
       case "read": {
-        const { arrow } = closure;
-        const {
-          continuation,
-          state: { result, continuations },
-          morphism
-        } = inputs;
-        closure = morphism;
-        inputs = {
-          state: {
-            result,
-            continuations: {
-              head: { case: "compose", arrow, continuation },
-              tail: continuations
-            }
-          }
+        continuations = {
+          head: { case: "compose", arrow: closure.arrow, continuation },
+          tail: continuations
         };
+        closure = morphism;
         continue;
       }
       case "fix": {
-        const { continuation, state, morphism } = inputs;
-        const entry = entries.get(closure);
+        const entry = entries === null ? undefined : entries.get(closure);
         if (entry === undefined) {
+          if (entries === null) entries = new Map();
           const { key, combinators, parsers } = closure;
-          const reduce = {
+          continuation = {
             case: "reduce",
             continuations: { head: continuation, tail: null },
             entries,
             values: null
           };
-          entries.set(closure, reduce);
+          entries.set(closure, continuation);
           closure = combinators[key](parsers);
-          inputs = { continuation: reduce, state, morphism };
           continue;
         }
         // Somebody already entered this nonterminal at this position. Wait for its
         // values instead of parsing it again. This is what permits left recursion.
         entry.continuations = { head: continuation, tail: entry.continuations };
-        closure = morphism;
         for (let list = entry.values; list !== null; list = list.tail)
-          closure = {
+          morphism = {
             case: "resume",
             continuation,
             value: list.head,
-            morphism: closure
+            morphism
           };
-        inputs = { state };
+        closure = morphism;
         continue;
       }
       case "reduce": {
         // Values produced without consuming a token are remembered for the
         // continuations which are yet to be registered during the same step.
         if (closure.entries === entries)
-          closure.values = { head: inputs.value, tail: closure.values };
-        closure = { case: "concat", continuations: closure.continuations };
-        continue;
+          closure.values = { head: value, tail: closure.values };
       }
+      // falls through
       case "concat": {
-        let { continuations } = closure;
-        const { value, state, morphism } = inputs;
-        closure = morphism;
-        while (continuations !== null) {
-          closure = {
+        let list = closure.continuations;
+        if (list === null) {
+          closure = morphism;
+          continue;
+        }
+        for (; list.tail !== null; list = list.tail)
+          morphism = {
             case: "resume",
-            continuation: continuations.head,
+            continuation: list.head,
             value,
-            morphism: closure
+            morphism
           };
-          continuations = continuations.tail;
-        }
-        inputs = { state };
+        closure = list.head;
         continue;
       }
       case "resume": {
-        const { continuation, value, morphism } = closure;
-        const { state } = inputs;
-        closure = continuation;
-        inputs = { value, state, morphism };
+        ({ value, morphism } = closure);
+        closure = closure.continuation;
         continue;
       }
       case "cons": {
-        const {
-          value,
-          state: { result, continuations },
-          morphism
-        } = inputs;
+        results = { head: value, tail: success ? results : null };
+        success = true;
         closure = morphism;
-        inputs = {
-          state: {
-            result: {
-              success: true,
-              values: {
-                head: value,
-                tail: result.success ? result.values : null
-              }
-            },
-            continuations
-          }
-        };
         continue;
       }
+      case "identity":
+        return {
+          result: success
+            ? { success, values: results }
+            : { success, errors: results },
+          continuations
+        };
       // no default
     }
   }
-
-  return inputs.state;
 };

-const cons = { case: "cons" };
-
-const empty = { result: { success: false, errors: null }, continuations: null };
-
-const identity = { case: "identity" };
-
-const begin = (parser) =>
-  apply({
-    closure: parser,
-    inputs: { continuation: cons, state: empty, morphism: identity }
-  });
+const begin = (parser) => apply(parser, undefined, cons);

 const next = (continuations, value) =>
-  apply({
-    closure: { case: "concat", continuations },
-    inputs: { value, state: empty, morphism: identity }
-  });
+  apply({ case: "concat", continuations }, value, null);

 export { pure, bind, map, alt, fail, read, fix, begin, next };
diff --git a/src/parsers.test.ts b/src/parsers.test.ts
index 7f51a33..26213d0 100644
--- a/src/parsers.test.ts
+++ b/src/parsers.test.ts
@@ -1,5 +1,5 @@
 import type { ParserResult, Parser } from "./parsers";
-import { pure, map, alt, fail, read, fix, begin, next } from "./parsers";
+import { pure, bind, map, alt, fail, read, fix, begin, next } from "./parsers";

 const parse = <E, R>(
   parser: Parser<string, E, R>,
@@ -79,4 +79,30 @@ describe("syntactics", () => {
       values: { head: "aabbbb", tail: null }
     });
   });
+
+  it("should correctly parse context-sensitive grammars", () => {
+    expect.assertions(2);
+    const twice = bind(alt(char("a"), char("b")), char);
+    expect(parse(twice, "bb")).toStrictEqual({
+      success: true,
+      values: { head: "b", tail: null }
+    });
+    expect(parse(twice, "ba").success).toBe(false);
+  });
+
+  it("should accept empty sequences, alternatives and continuations", () => {
+    expect.assertions(3);
+    const failure = {
+      result: { success: false, errors: null },
+      continuations: null
+    };
+    expect(begin(map(() => "empty")).result).toStrictEqual({
+      success: true,
+      values: { head: "empty", tail: null }
+    });
+    expect(begin(alt())).toStrictEqual(failure);
+    // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- tests a misuse
+    // @ts-expect-error -- JavaScript programs can forget to check for null
+    expect(next(null, "a")).toStrictEqual(failure);
+  });
 });
```
