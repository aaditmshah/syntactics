# 10. When should the sheet close?

**You have:** version 1.0.1. **You will build:** the heart of today's engine. **You will be able to:** explain three bugs by one cause, and why the repair made the code shorter.

## From memory

1. Name the three kinds of records in the loop, and one example of each.
2. When does `tie` run?
3. Why does version 1.0.1 make a new scope?

<details>
<summary>Answers</summary>

1. Parsers (`pure`), continuations (`compose`), morphisms (`run`). There are more examples in [chapter 9](09-defunctionalization.md#step-1-find-the-functions).
2. When all the rules of a nonterminal have been explored at this position.
3. So that two uses of one grammar don't write on each other's sheets.

</details>

## Break it, three times

**One.** At the end of chapter 9, `x → y | y + x` with `y → a | ( x )` doubled its threads at every bracket. Let us write down which nonterminals are _explored_, before any token is read:

<!-- run -->

```js
import * as library from "./09-defunctionalized.mjs";
import { complete } from "./helpers.mjs";

const { alt, begin, char, fix, map } = complete(library);
const join = (...values) => values.join("");
const explored = [];

const { x } = fix({
  x: ({ x, y }) => {
    explored.push("x");
    return alt(y, map(join, y, char("+"), x));
  },
  y: ({ x }) => {
    explored.push("y");
    return alt(char("a"), map(join, char("("), x, char(")")));
  }
});

begin(x);
console.log(explored);
```

**Predict** the list. How often is `y` explored?

<details>
<summary>What it prints</summary>

```text
[ 'x', 'y', 'y' ]
```

Twice. Both rules of `x` need a `y`, one after the other. When the second one comes to the desk, the first search has just ended, and the desk has been cleared. So it starts again from the beginning. Then each `(` goes to _both_ copies, and each copy looks for an `x`, which explores `y` twice…

</details>

**Two.** Chapter 6 confessed to a crack: `a → ε | a a x`. We stop it after 1,000 explorations, because it would never stop by itself:

<!-- run -->

```js
import * as library from "./09-defunctionalized.mjs";
import { complete } from "./helpers.mjs";

const { alt, begin, char, fix, map, pure } = complete(library);
let explored = 0;
const { a } = fix({
  a: ({ a }) => {
    explored += 1;
    if (explored > 1000) throw new Error("explored it 1,000 times");
    return alt(
      pure(""),
      map((x, y, z) => x + y + z, a, a, char("x"))
    );
  }
});

try {
  begin(a);
} catch (error) {
  console.log(error.message);
}
```

```text
explored it 1,000 times
```

`tie` clears the desk, and then gives out the empty value. The first `a` of `a a x` receives it. Then the rule needs its second `a`, at the same position. The desk is clear. So a new search starts, which finds an empty value, and gives it out…

**Three.** Chapter 7 showed that an old state can be damaged by an exception: `tie` never came to clear the desk.

What do the three have in common? Think for a minute before you go on.

## The idea: leave the sheet out until the next token

In all three, **the sheet is taken away at the wrong moment**. We took it away when the _exploration_ was over. But the second visitor asks for the same thing, at the same position. So the answer should be the same. The right moment is when the _position_ is over.

Why did we clear it so early? Because of the early values. Who signs after they were given out will miss them. That was the reason for `rec` and `tie`. There is another way:

> **The display.** Give a value to everybody who has signed so far, at once. And put a copy of it on **display**, on the desk. Who comes later signs the sheet, takes a copy of everything on display, and has missed nothing. When the loudspeaker calls the next token, all sheets and displays are cleared away together.

Does everybody get everything, exactly once? Take one visitor and one value. Either the visitor comes first, and is on the sheet when the value is given out. Or the value comes first, and is on display when the visitor signs. One of the two is true, and never both.

It doesn't matter any more when the sheet is final. Nobody has to wait for that moment. So there is no knot to tie.

## Build it

This is the library as it is today: [`src/parsers.js`](../../../src/parsers.js). (Our `10-shared-entries.mjs` passes it on.) Open it beside version 1.0.1.

Where do the desks live? In one map, which is made at the start of every step:

<!-- from: ../../../src/parsers.js -->

```js
const apply = (application) => {
  let { closure, inputs } = application;

  // The nonterminals entered, and the forests made, during this step, i.e. at this
  // input position. The former are the closure of an LR item set. It's local to the step. Hence, parse states
  // are persistent, and an exception thrown by an arrow can't corrupt them.
  const entries = new Map();

  while (closure.case !== "identity") {
    switch (closure.case) {
```

`apply` runs once for `begin`, and once for every token. So `entries` belongs to one position of one parse. This is a much better office than the scopes of chapter 7: nobody else can ever see it, and it vanishes by itself. (Ignore the words "LR item set" until chapter 13.)

What is the key of the map? The parser itself. So a nonterminal must be one and the same object, wherever it is used. That makes `fix` smaller:

<!-- diff: ../../research/probes/engine-v1.0.1.mjs ../../../src/parsers.js -->

```diff
 const fix = (combinators) => {
-  const states = {};
   const parsers = {};
-  for (const key of Object.keys(combinators)) {
-    states[key] = null;
-    parsers[key] = { case: "fix", key, combinators, states, parsers };
-  }
+  for (const key of Object.keys(combinators))
+    parsers[key] = { case: "fix", key, combinators, parsers };
   return parsers;
 };
```

No `states`, no floor plan, no `null`. The library has a comment above it, which you can now read:

<!-- from: ../../../src/parsers.js -->

```js
// Every nonterminal is one stable object, because `apply` uses its identity to
// recognize when two threads enter the same nonterminal at the same position.
```

There is another comment above `apply`. It is chapter 9 in six lines:

<!-- from: ../../../src/parsers.js -->

```js
// The interpreter is a parser written in continuation-passing style and then
// defunctionalized: `closure` is the function being called, and `inputs` are its
// arguments. See wiki/research/engine-notes.md for the version with functions.
// - `continuation` says what to do with a value.
// - `morphism` says what to do after this branch, i.e. the next alternative.
// - `state` accumulates the results and the suspended reads of this position.
```

### `case "fix"`

<!-- from: ../../../src/parsers.js -->

```js
      case "fix": {
        const { continuation, state, morphism } = inputs;
        const entry = entries.get(closure);
        if (entry === undefined) {
          const { key, combinators, parsers } = closure;
          const reduce = {
            case: "reduce",
            continuations: { head: continuation, tail: null },
            entries,
            values: null
          };
          entries.set(closure, reduce);
          closure = combinators[key](parsers);
          inputs = { continuation: reduce, state, morphism };
          continue;
        }
```

If nobody has come here in this step, make an [entry](../../reference/glossary.md#entry). It is a record of a new kind, `reduce`. It holds the sheet, `continuations`, with our own card on it, and the display, `values`, with nothing on it. Then explore the rules, with this record as their card.

The last argument is remarkable: `morphism`. There is no special note for "after the exploration", because nothing has to happen then.

<!-- from: ../../../src/parsers.js -->

```js
        // Somebody already entered this nonterminal at this position. Wait for its
        // values instead of parsing it again. This is what permits left recursion.
        entry.continuations = { head: continuation, tail: entry.continuations };
        closure = morphism;
        for (let list = entry.values; list !== null; list = list.tail)
          closure = {
            case: "resume",
            continuation,
            value: list.head,
            morphism: closure
          };
        inputs = { state };
        continue;
      }
```

Otherwise sign the sheet, and take a copy of everything on display. The loop builds the same kind of chain as `concat`, but the other way round: one card, many values. If nothing is on display, the chain is only `morphism`, and we leave.

### `case "reduce"`

<!-- from: ../../../src/parsers.js -->

```js
      case "reduce": {
        // Values produced without consuming a token are remembered for the
        // continuations which are yet to be registered during the same step.
        if (closure.entries === entries)
          closure.values = { head: inputs.value, tail: closure.values };
        closure = { case: "concat", continuations: closure.continuations };
        continue;
      }
```

A value has been found. Put it on display, and give it to everybody on the sheet, by turning into a `concat`. The `inputs` stay as they are.

And the condition? This record lives longer than its step. It sits in the cards on the tray, as `rec` did. So a value may arrive ten tokens later. Then nobody can sign this sheet any more, and a display would be useless: a growing list which nobody reads. How does the record know? It remembers the map that it was born in. If that is the map of the current step, its position is still open.

This condition also makes old states safe. After its own step, an entry is never changed again. Whatever happens later, even an exception, can't touch it.

### What is gone

`rec`, `tie`, the scopes, and the changing of a record that was already handed out as something else. We needed them to close the sheet early. Nothing else in the loop has changed, apart from two additions which we ignore for now. `pack` and `collect` are [chapter 11](11-packing.md). The word `label` in `read` and `bind` is [chapter 12](12-real-parser.md).

## Trace it

`x → y | y + x`, with `y → a` to keep it short. All of position 0:

| Turn | `closure` | What happens                                                     | Sheet of `x` | Sheet of `y`        |
| ---- | --------- | ---------------------------------------------------------------- | ------------ | ------------------- |
| 1    | `fix`     | `x` has no entry. Make one, and explore                          | `cons`       |                     |
| 2    | `alt`     | Make the chain                                                   | `cons`       |                     |
| 3    | `run`     | Start rule 2, `map(join, y, +, x)`                               | `cons`       |                     |
| 4    | `bind`    | Make a card C1: "then `+` and an `x`"                            | `cons`       |                     |
| 5    | `fix`     | `y` has no entry. Make one, and explore                          | `cons`       | C1                  |
| 6    | `read`    | Wait for `a`. Follow the note                                    | `cons`       | C1                  |
| 7    | `run`     | Start rule 1. It is `y`, and its card is the `reduce` of `x`     | `cons`       | C1                  |
| 8    | `fix`     | `y` **has** an entry. Sign, and leave. The next note: `identity` | `cons`       | C1, `reduce` of `x` |

In v1.0.1, turn 8 would have explored `y` again. One read waits, where there used to be two.

**Your turn.** Do the same for `a → ε | a a x`, the grammar that never ended. Go on until the `read`. What is on the display when the second `a` is needed?

<details>
<summary>Answer</summary>

| Turn | `closure` | What happens                                                | Sheet of `a`   | Display |
| ---- | --------- | ----------------------------------------------------------- | -------------- | ------- |
| 1    | `fix`     | No entry. Make one, and explore                             | `cons`         |         |
| 2    | `alt`     | Make the chain                                              | `cons`         |         |
| 3    | `run`     | Start rule 2                                                | `cons`         |         |
| 4    | `bind`    | Make a card C1: "then another `a`, and `x`"                 | `cons`         |         |
| 5    | `fix`     | There is an entry. Sign. Nothing is on display              | `cons`, C1     |         |
| 6    | `run`     | Start rule 1                                                | `cons`, C1     |         |
| 7    | `pure`    | Give `""` to `reduce`                                       | `cons`, C1     |         |
| 8    | `reduce`  | Put it on display. Give it to the sheet                     | `cons`, C1     | `""`    |
| 9    | `concat`  | Make the chain                                              | `cons`, C1     | `""`    |
| 10   | `resume`  | Give `""` to `cons`                                         | `cons`, C1     | `""`    |
| 11   | `cons`    | A result                                                    | `cons`, C1     | `""`    |
| 12   | `resume`  | Give `""` to C1                                             | `cons`, C1     | `""`    |
| 13   | `compose` | C1 needs a second `a`                                       | `cons`, C1     | `""`    |
| 14   | `bind`    | Make a card C2: "then `x`"                                  | `cons`, C1     | `""`    |
| 15   | `fix`     | There is an entry. Sign, **and take `""` from the display** | `cons`, C1, C2 | `""`    |
| 16   | `resume`  | Give `""` to C2                                             | `cons`, C1, C2 | `""`    |
| 17   | `compose` | C2 needs an `x`                                             | `cons`, C1, C2 | `""`    |
| 18   | `bind`    | Make a card                                                 | `cons`, C1, C2 | `""`    |
| 19   | `read`    | Wait for `x`. Follow the note: `identity`                   | `cons`, C1, C2 | `""`    |

Here are both tables from the machine. The tracer's `load(10)` watches today's library:

<!-- run -->

```js
import { complete } from "./helpers.mjs";
import { load } from "./tracer.mjs";

const engine = complete(await load(10));
const { alt, begin, char, fix, map, pure, turns } = engine;
const join = (...values) => values.join("");

const { x } = fix({
  x: ({ x, y }) => alt(y, map(join, y, char("+"), x)),
  y: () => char("a")
});
begin(x);
console.log(turns.splice(0).join(" "));

const { a } = fix({
  a: ({ a }) => alt(pure(""), map(join, a, a, char("x")))
});
begin(a);
console.log(turns.splice(0).join(" "));
```

```text
fix alt run bind fix read run fix
fix alt run bind fix run pure reduce concat resume cons resume compose bind fix resume compose bind read
```

</details>

## Did it help?

All three failures, with today's engine:

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { array, complete } from "./helpers.mjs";

const { alt, begin, char, fix, map, next, parse, pure } = complete(library);
const join = (...values) => values.join("");
const count = (state) => array(state.continuations).length;

// One: threads which double.
const { x } = fix({
  x: ({ x, y }) => alt(y, map(join, y, char("+"), x)),
  y: ({ x }) => alt(char("a"), map(join, char("("), x, char(")")))
});
let state = begin(x);
for (let depth = 1; depth <= 6; depth += 1)
  state = next(state.continuations, "(");
console.log("after 6 brackets:", count(state), "waiting");

// Two: a grammar which never ended.
const { a } = fix({
  a: ({ a }) =>
    alt(
      pure("e"),
      map((p, q, r) => `(${p}${q}${r})`, a, a, char("x"))
    )
});
console.log(parse(a, "x"), parse(a, "xx"));

// Three: an old state, damaged by an exception.
let broken = false;
const { s } = fix({
  s: ({ s, t }) => alt(char("a"), map(join, char("("), t)),
  t: ({ s }) =>
    alt(
      s,
      map(() => {
        if (broken) throw new Error("broken");
        return "-";
      }, pure(null))
    )
});
const old = next(begin(s).continuations, "(");
console.log(count(next(old.continuations, "(")), "waiting");
broken = true;
try {
  next(old.continuations, "(");
} catch (error) {
  console.log(error.message);
}
broken = false;
console.log(count(next(old.continuations, "(")), "waiting");
```

```text
after 6 brackets: 2 waiting
[ '(eex)' ] [ '(e(eex)x)', '((eex)ex)' ]
2 waiting
broken
2 waiting
```

One change repaired three bugs. That is a good sign that we found the cause, and didn't only treat the symptoms.

One thing is different: when there are several results, their _order_ can differ from version 1.0.1. The values arrive in another order. The set of results is the same. `check.mjs` compares the two engines on random grammars.

## Exercises

**Warm-up.** Which of these records exist only in v1.0.1, only today, or in both? `rec`, `run`, `reduce`, `tie`, `concat`, `resume`.

<details>
<summary>Solution</summary>

Only in v1.0.1: `rec` and `tie`. Only today: `reduce`. The others are in both.

</details>

**Core.** Remove the condition in `case "reduce"` in your head, so that every value is put on display, always. Are the results still right? What gets worse?

<details>
<summary>Solution</summary>

They are right. After the step, nobody looks at this display. But the list grows with every value, for as long as the parse goes on. And continuing an old state would change it. Nobody could see that today. It is still a promise worth keeping.

</details>

**Stretch.** The key of the map is the parser _object_. What if a nonterminal is made anew every time it is used? Predict how many reads wait in each case.

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { array, complete } from "./helpers.mjs";

const { alt, begin, char, fix, map } = complete(library);
const join = (...values) => values.join("");
const make = () => fix({ y: () => char("a") }).y;
const once = make();

const shared = alt(once, map(join, once, char("+")));
const separate = alt(make(), map(join, make(), char("+")));

console.log(array(begin(shared).continuations).length);
console.log(array(begin(separate).continuations).length);
```

<details>
<summary>Solution</summary>

```text
1
2
```

Two calls of `make` give two nonterminals. They look alike, but the engine compares identities, and doesn't look inside. If you make a nonterminal inside an arrow, and it is left-recursive _through that arrow_, it never ends: every visit is the first one. So call `fix` outside, once.

</details>

**From chapter 7.** In v1.0.1, the second visitor needs the parsers of the right scope in order to find the right desk. How does today's engine tell a visitor "from inside" from a visitor "from outside"?

<details>
<summary>Solution</summary>

It doesn't have to. A parse inside a parse is another call of `apply`, with another map. And within one call, everybody who asks for the same nonterminal is at the same position, and gets the same answer.

</details>

## A trap

"The engine remembers results, so it never parses the same piece twice." It remembers them for _one position_, and drops them at the next token. It needs no table for the whole input.

## Explain it

In two sentences: why is it better to close the sheet at the end of the position than at the end of the exploration?

## What breaks next

Every nonterminal is now explored once per position. That sounds as if everything were fast. Try the most ambiguous little grammar there is, `s → a | s s`:

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, parse } = complete(library);
const { s } = fix({
  s: ({ s }) =>
    alt(
      char("a"),
      map((x, y) => `(${x}${y})`, s, s)
    )
});

for (let length = 1; length <= 10; length += 1)
  console.log(length, parse(s, "a".repeat(length)).length);
```

```text
1 1
2 1
3 2
4 5
5 14
6 42
7 132
8 429
9 1430
10 4862
```

Ten letters have 4,862 trees. For 40 letters the number has 21 digits. We can't list them, whatever we do. [Chapter 11](11-packing.md) stops listing.

## Go deeper

- [The list that closed too early](../../blog/the-list-that-closed-too-early.md) tells how this was found.
- Remembering the consumers and the values together, for each nonterminal and position, is the method of Johnson's 1995 paper. [Prior art](../../research/prior-art.md#the-mechanism-of-fix) compares it with v1.0.1.
