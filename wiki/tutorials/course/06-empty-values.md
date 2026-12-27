# 6. What if the value comes before the consumers?

**You have:** a `fix` that survives left recursion, but loses parses when a rule matches nothing. **You will build:** a shelf for values that come too early. **You will be able to:** explain what "tying the knot" means.

There are more moving parts from here on. So we don't ask you to invent this fix. We look at the failure, then at a worked trace, and then you practise.

## From memory

1. Somebody comes to a desk where the search is already going on. What happens?
2. Chapter 5's `fix` has two names, `waiting` and `consumers`. Why?
3. What does `pure` do with its continuation, and when?

<details>
<summary>Answers</summary>

1. They put their card on the sheet, and leave.
2. `waiting` is what lies on the desk now, and is cleared. `consumers` is one particular sheet, which the special card remembers.
3. It calls it, exactly once, at once.

</details>

## Break it

<!-- run -->

```js
import * as engine from "./05-left-recursion.mjs";
import { watch } from "./helpers.mjs";

const { alt, char, fix, map, pure } = engine;
const { bs } = fix({
  bs: ({ bs }) =>
    alt(
      pure(""),
      map((x, y) => x + y, bs, char("b"))
    )
});

watch(engine, bs, "b");
```

**Predict.** How many reads should be waiting at the start? How many are?

<details>
<summary>What it prints</summary>

```text
start     results [""], reads waiting 0
at b      nobody is waiting for a token
```

There should be one, for a `b`. There is none.

</details>

Look at position 0, event by event:

| Event                                                      | Sheet of `bs` | Results | Reads waiting |
| ---------------------------------------------------------- | ------------- | ------- | ------------- |
| `begin` comes with C0                                      | C0            |         |               |
| Rule 1, `ε`: the value `""` is found. Give it to the sheet | C0            | `""`    |               |
| Rule 2 comes to the desk with C1: "read `b`…". It signs    | C0, C1        | `""`    |               |
| The desk is cleared                                        | C0, C1        | `""`    | none          |

C1 signed one moment too late. The value had already been given out. If the rules are swapped, C1 signs first, and all is well.

In chapter 5 this couldn't happen, because every rule read a token first. By the time the token came, everybody had signed. A nonterminal that can match nothing is called [nullable](../../reference/glossary.md#nullable), and its values can come before its consumers.

## The idea: put early values on a shelf

When is the sheet complete? When all the rules have been explored at this position. Until then, somebody may still sign.

> **The shelf.** If a value is found while the search is still going on, put it on a **shelf** behind the desk. When the exploration is over, the sheet is final. Then give everything on the shelf to everybody on the sheet.

These are called [early values](../../reference/glossary.md#early-value).

## Build it

The change from chapter 5 to [`06-empty-values.mjs`](code/06-empty-values.mjs):

<!-- diff: code/05-left-recursion.mjs code/06-empty-values.mjs -->

```diff
       const consumers = [continuation];
+      const early = [];
+      let done = false;
+      const deliver = (value, later) =>
+        consumers.reduce((acc, consumer) => consumer(value, acc), later);
       waiting = consumers;
-      const result = combinators[key](parsers)(
-        (value, later) =>
-          consumers.reduce((acc, consumer) => consumer(value, acc), later),
-        state
-      );
-      waiting = null;
-      return result;
+      const result = combinators[key](parsers)((value, later) => {
+        if (done) return deliver(value, later);
+        early.push(value);
+        return later;
+      }, state);
+      // Tie the knot: the list is final. Hence, deliver the early values.
+      done = true;
+      waiting = null;
+      return early.reduce((later, value) => deliver(value, later), result);
```

- `deliver` is the old special card: give the value to everybody on the sheet.
- The new special card asks one question first: is the exploration done? If it is, deliver. If not, put the value on the shelf, `early`, and pass the tray on unchanged.
- After the exploration, set `done`, clear the desk, and deliver what is on the shelf.

### Tie the knot

There is a circle here, and it is worth seeing. The rules need a card before they can be explored. The card needs the final sheet. And the sheet is final only after the rules have been explored.

We break the circle with a card that can be **changed after it was handed out**. While the exploration is going on, it means "put it on the shelf". Then we flip `done`, and from that moment the same card means "deliver". Programmers call this [tying the knot](../../reference/glossary.md#tie-the-knot): make a thing with a loose end, hand it out, and join the ends afterwards.

Remember this. In chapter 9 you will meet a line of code that looks like dark magic. It is this one.

## Trace it

The same grammar, with the shelf:

| Event                                                     | Sheet of `bs` | Shelf | Results | Reads waiting |
| --------------------------------------------------------- | ------------- | ----- | ------- | ------------- |
| `begin` comes with C0                                     | C0            |       |         |               |
| Rule 1: the value `""` is found. Put it on the shelf      | C0            | `""`  |         |               |
| Rule 2 signs with C1                                      | C0, C1        | `""`  |         |               |
| Exploration over. The sheet is final, the desk is cleared | C0, C1        | `""`  |         |               |
| Give `""` to C0: a result                                 | C0, C1        |       | `""`    |               |
| Give `""` to C1: wait for `b`                             | C0, C1        |       | `""`    | `b`           |

<!-- run -->

```js
import * as engine from "./06-empty-values.mjs";
import { watch } from "./helpers.mjs";

const { alt, char, fix, map, pure } = engine;
const { bs } = fix({
  bs: ({ bs }) =>
    alt(
      pure(""),
      map((x, y) => x + y, bs, char("b"))
    )
});

watch(engine, bs, "bb");
```

```text
start     results [""], reads waiting 1
after b   results ["b"], reads waiting 1
after b   results ["bb"], reads waiting 1
```

**Your turn.** Here is a harder case: `s → c | n s b` with `n → ε | x`. At first sight `s` is not left-recursive, because `n` stands in front. But `n` can vanish. This is [hidden left recursion](../../reference/glossary.md#hidden-left-recursion). Fill in the rest of the table for position 0.

| Event                                                                   | Sheet of `s` | Sheet of `n` | Shelf of `n` | Reads waiting |
| ----------------------------------------------------------------------- | ------------ | ------------ | ------------ | ------------- |
| `begin` comes to `s` with C0                                            | C0           |              |              |               |
| Rule 1 waits for `c`                                                    | C0           |              |              | `c`           |
| Rule 2 comes to `n` with C1: "then an `s`, then `b`, then it is an `s`" | C0           | C1           |              | `c`           |
| `n`, rule 1: …                                                          |              |              |              |               |
| `n`, rule 2: …                                                          |              |              |              |               |
| `n` is explored: …                                                      |              |              |              |               |
| C1 goes on: …                                                           |              |              |              |               |

<details>
<summary>Answer</summary>

| Event                                                                   | Sheet of `s` | Sheet of `n` | Shelf of `n` | Reads waiting |
| ----------------------------------------------------------------------- | ------------ | ------------ | ------------ | ------------- |
| `begin` comes to `s` with C0                                            | C0           |              |              |               |
| Rule 1 waits for `c`                                                    | C0           |              |              | `c`           |
| Rule 2 comes to `n` with C1: "then an `s`, then `b`, then it is an `s`" | C0           | C1           |              | `c`           |
| `n`, rule 1: `ε` matches. We write its value as `-`. On the shelf       | C0           | C1           | `-`          | `c`           |
| `n`, rule 2: waits for `x`                                              | C0           | C1           | `-`          | `c`, `x`      |
| `n` is explored: its shelf is given to C1                               | C0           | C1           |              | `c`, `x`      |
| C1 goes on: it needs an `s`. The desk is busy, so it signs with C2      | C0, C2       | C1           |              | `c`, `x`      |

Desk `s` is still busy at the end, because all this happened _while_ rule 2 of `s` was being explored. That is why the second visit is noticed. C2 says "then `b`, then it is an `s`".

<!-- run -->

```js
import * as engine from "./06-empty-values.mjs";
import { watch } from "./helpers.mjs";

const { alt, char, fix, map, pure } = engine;
const { s } = fix({
  s: ({ n, s }) =>
    alt(
      char("c"),
      map((x, y, z) => `[${x}${y}${z}]`, n, s, char("b"))
    ),
  n: () => alt(pure("-"), char("x"))
});

watch(engine, s, "cbb");
```

```text
start     results [], reads waiting 2
after c   results ["c"], reads waiting 1
after b   results ["[-cb]"], reads waiting 1
after b   results ["[-[-cb]b]"], reads waiting 1
```

</details>

## Exercises

**Warm-up.** Which of these nonterminals are nullable? `a → ε | x`, `b → a a`, `c → a y`, `d → d z | b`.

<details>
<summary>Solution</summary>

`a`, `b` and `d`. For `b`, both `a`s can vanish. For `d`, the second rule is a `b`, which can vanish. `c` always contains a `y`.

</details>

**Core.** Write `many(parser)` again, zero or more items as an array. This time use left recursion. Then parse `aaa` with it.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, char, fix, map, parse, pure } from "./06-empty-values.mjs";

const many = (parser) =>
  fix({
    items: ({ items }) =>
      alt(
        pure([]),
        map((array, item) => [...array, item], items, parser)
      )
  }).items;

console.log(parse(many(char("a")), "aaa"));
```

```text
[ [ 'a', 'a', 'a' ] ]
```

It starts with the empty array, and adds one item at a time, from left to right. The library has this function too, in `src/combinators.ts`.

</details>

**Stretch.** A search starts at one position. Can a value that it finds at a _later_ position still come too early?

<details>
<summary>Solution</summary>

No. A token is called out only when the tray has been everywhere, so every exploration is over, and every sheet is final. That is why `done` never has to be set back to `false`. (A search that _starts_ at the later position has a shelf of its own, and may need it.)

</details>

**Stretch, from chapter 3.** We said that states are persistent. But now cards can change, because `done` is flipped. Why can you still continue an old state twice?

<details>
<summary>Solution</summary>

Everything that is changed is changed _before_ the step ends. When the driver gets a state, all the knots in it are tied, and nothing in it will change again. (One exception is waiting for you in the next chapter.)

</details>

## A trap

"The shelf is emptied at the end of the parse." It is emptied at the end of the exploration, at the _same position_, before the next token.

## Where this is still wrong

There is a crack in this design, and we would rather show it than hide it. When the early values are given out, the desk has already been cleared. What if a consumer, on receiving an early value, comes to the _same desk_ again, at the same position? It is free, so a second search starts. With the grammar `A → ε | A A x` that goes on for ever. The library had this flaw up to version 1.0.1, and in it. You will find the cause in [chapter 10](10-shared-entries.md), and remove it.

**See it.** In [the machine](machine/index.html), choose the list that may be empty, and swap its two rules. The found rules and the sheet stay the same. That's what this chapter was for.

## Explain it

In two sentences: why must an early value wait?

## What breaks next

`waiting` is cleared when the exploration is over. What if it never gets there? The functions that _you_ give to `map` run inside the exploration, and they can throw:

<!-- run -->

```js
import { alt, char, fix, map, parse, pure } from "./06-empty-values.mjs";

let broken = true;
const start = () => {
  if (broken) throw new Error("broken");
  return "";
};

const { bs } = fix({
  bs: ({ bs }) =>
    alt(
      map(start, pure(null)),
      map((x, y) => x + y, bs, char("b"))
    )
});

try {
  parse(bs, "b");
} catch (error) {
  console.log(error.message);
}

broken = false;
console.log(parse(bs, "b"));
```

```text
broken
[]
```

We repaired the function, and the grammar is still broken. It will be broken until the program ends. [Chapter 7](07-scopes.md) finds out who is to blame.
