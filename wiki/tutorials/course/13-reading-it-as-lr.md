# 13. What is this thing called?

**You have:** the whole library. **You will build:** a window into the state of a parse. **You will be able to:** recognise shift, reduce and goto in the engine, and talk about it with people who learnt parsing from a textbook.

## From memory

1. Which records make up the "sheet" of a nonterminal today?
2. What are the captured fields of `compose`?
3. What is in `state.continuations` after a step?

<details>
<summary>Answers</summary>

1. The field `continuations` of a `reduce` record: a linked list of cards.
2. `arrow` and `continuation` (and `label`).
3. One `compose` for every `read` that is waiting for the next token.

</details>

## Break it

Chapter 9 promised that we can look into the state. Let us do it, for a small grammar of sums, after `n+`:

```
E → T | E + T
T → n | ( E )
```

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { complete } from "./helpers.mjs";

const { alt, begin, char, fix, map, next } = complete(library);
const { E } = fix({
  E: ({ E, T }) =>
    alt(
      T,
      map((x, _, y) => [x, y], E, char("+"), T)
    ),
  T: ({ E }) =>
    alt(
      char("n"),
      map((_open, x, _close) => x, char("("), E, char(")"))
    )
});

let state = begin(E);
for (const token of "n+") state = next(state.continuations, token);
console.dir(state.continuations, { depth: 1 });
```

**Predict:** will you be able to see that we are in the middle of `E + T`?

<details>
<summary>What it prints</summary>

```text
{
  head: {
    case: 'compose',
    arrow: [Function (anonymous)],
    continuation: [Object],
    label: null
  },
  tail: { head: [Object], tail: null }
}
```

Everything is in there, and it tells us nothing. The interesting part is in the arrows, and those are functions made by `map`.

</details>

## The idea: a dot that shows where we are

How would you tell somebody how far you have got with a rule? Put a finger on it. In print, a dot:

```
E → E + • T
```

We have an `E` and a `+`, and need a `T` next. A rule with such a dot is called an [item](../../reference/glossary.md#item).

And here is the point: **each arrow inside `map` _is_ an item.** `map(f, E, plus, T)` makes three arrows, one after the other. The second one waits for the `+`. So while it waits, it stands for `E → E • + T`. When it runs, it makes the parser for `T`, and the third one waits: `E → E + • T`.

## Build it

So we write a `map` that puts a label on its arrows. This is the heart of [`13-items.mjs`](code/13-items.mjs):

<!-- from: code/13-items.mjs -->

```js
export const rule = (name, body, action, ...parsers) => {
  const symbols = body.split(" ");
  const item = (dot) =>
    [`${name} →`, ...symbols.slice(0, dot), "•", ...symbols.slice(dot)].join(
      " "
    );
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(action(...values))
      : bind(
          parsers[index],
          label((value) => iterate(index + 1, [...values, value]), item(index))
        );
  return iterate(0, []);
};
```

It is `map`, with two more arguments for the text. `label` stores the item in a property of the arrow. (A function is an object, so it can have properties.) The engine never notices.

Who waits for a `T`? The cards on the sheet of `T`. Who waits for _them_? Follow their `continuation`. In this way we can walk from the tray to every card that is alive. `watchItems` in the same file does that, and writes down for each item at which position it was created:

<!-- run -->

```js
import { alt, fix } from "./10-shared-entries.mjs";
import { rule, token, watchItems } from "./13-items.mjs";

const { E } = fix({
  E: ({ E, T }) =>
    alt(
      rule("E", "T", (x) => x, T),
      rule("E", "E + T", (x, _, y) => `(${x}+${y})`, E, token("+"), T)
    ),
  T: ({ E }) =>
    alt(
      rule("T", "n", (x) => x, token("n")),
      rule("T", "( E )", (_open, x, _close) => x, token("("), E, token(")"))
    )
});

watchItems(E, "n+(n");
```

```text
start: results []
  0: T → • n | T → • ( E ) | E → • T | E → • E + T
after n: results ["n"]
  1: E → E • + T
  0: E → • E + T
after +: results []
  2: T → • n | T → • ( E ) | E → E + • T
  0: E → • E + T
after (: results []
  3: T → • n | T → • ( E ) | E → • T | E → • E + T | T → ( • E )
  2: E → E + • T
  0: E → • E + T
after n: results []
  4: E → E • + T | T → ( E • )
  3: E → • E + T | T → ( • E )
  2: E → E + • T
  0: E → • E + T
```

Take your time with this output. Every line is a position, and says what is still going on from there. Look at the last block, after `n+(n`:

- Position 4: we have an `E`. It could go on with `+`, or be closed by `)`.
- Position 3: somebody wants the `E` that started after the bracket.
- Position 2: `E → E + • T` still waits for its `T`. The bracket is going to be that `T`.
- Position 0: the outermost `E`, waiting to grow.

This is a stack! The newest is on top. When the bracket is closed, positions 3 and 4 are finished with, and position 2 goes on. We never wrote a stack. It is the chain of the cards.

## The same thing, in the words of a textbook

[LR parsing](../../reference/glossary.md#lr) was invented by Donald Knuth in 1965. A textbook would explain it with items, as follows. Start with the item for the whole thing. If the dot is in front of a nonterminal, that nonterminal can start here. So add all its rules, with the dot in front. Repeat until nothing is new. This is called the [closure](../../reference/glossary.md#closure-of-an-item-set) of the set. (It has nothing to do with JavaScript closures.) The finished set is an [LR state](../../reference/glossary.md#lr-state).

**Your turn.** Do it on paper, for the start of our grammar. Begin with `E → • T` and `E → • E + T`. What must you add?

<details>
<summary>Answer</summary>

`T` is behind a dot, so add `T → • n` and `T → • ( E )`. `E` is behind a dot as well, and its rules are there already. Finished: four items. Compare them with the block `start` above.

Did you notice what happened with `E`? "Its rules are there already" is the sentence that stops left recursion. In the engine it is `entries.get(closure)`: somebody has been here, so only sign the sheet.

</details>

A textbook parser has three moves:

- [**Shift**](../../reference/glossary.md#shift): read a token, and move the dot over it.
- [**Reduce**](../../reference/glossary.md#reduce): the dot is at the end of a rule. So replace what was read by the nonterminal of the rule.
- [**Goto**](../../reference/glossary.md#goto): go back to the items that were waiting for this nonterminal, and move _their_ dot over it.

And here is the dictionary:

| In a textbook          | In our picture                              | In the engine                                   |
| ---------------------- | ------------------------------------------- | ----------------------------------------------- |
| Item                   | a card                                      | a `compose` record                              |
| Closure of an item set | go to the desk, or sign if it is taken      | `case "fix"` and the map `entries`              |
| LR state               | all the cards that were written in one step | everything that one call of `apply` creates     |
| Shift                  | the loudspeaker                             | `next`                                          |
| Reduce                 | a value arrives at the desk                 | `case "reduce"`                                 |
| Goto                   | everybody on the sheet gets it              | `case "concat"`, then `resume`                  |
| The stack              | cards that mention cards                    | the chain of `continuation` and `continuations` |

Now you know why the record is called `reduce`, and what the comment above `entries` is talking about.

`check.mjs` tests the third row. It contains a small textbook implementation, and compares its states with our items for this grammar, on many inputs.

## Trace it

**Your turn.** The input is `n+n`. Name each thing that happens, as shift, reduce or goto. The first token is done for you.

| Token | What happens                                                                                       |
| ----- | -------------------------------------------------------------------------------------------------- |
| `n`   | Shift: `T → n •`. Reduce to `T`. Goto: `E → T •`. Reduce to `E`. Goto: `E → E • + T`, and a result |
| `+`   | …                                                                                                  |
| `n`   | …                                                                                                  |

<details>
<summary>Answer</summary>

| Token | What happens                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------ |
| `n`   | Shift: `T → n •`. Reduce to `T`. Goto: `E → T •`. Reduce to `E`. Goto: `E → E • + T`, and a result     |
| `+`   | Shift: `E → E + • T`. Closure: `T → • n` and `T → • ( E )`                                             |
| `n`   | Shift: `T → n •`. Reduce to `T`. Goto: `E → E + T •`. Reduce to `E`. Goto: `E → E • + T`, and a result |

</details>

So the actions run from the leaves to the root. First the small things are found, and then the bigger ones made of them. That is what [bottom-up](../../explanation/parsing-landscape.md) means. A rule is chosen only when all of it has been read. Left recursion is harmless for such a parser, because nobody has to say in advance how often the rule will be used.

## Where it is not LR

It would be nice to stop here and say "we built an LR parser". It isn't quite true, and the differences matter.

1. **No table.** An LR parser works out all its states before it sees any input, and stores them in a table. Our states are made on the way, and thrown away. With `bind` there could be no table: the rest of the grammar depends on values.
2. **No decisions.** An LR parser follows _one_ thread. If it doesn't know whether to shift or to reduce, that is a _conflict_, and the grammar is refused, or it peeks at the next token, which is called [lookahead](../../reference/glossary.md#lookahead). We follow all the threads, and let the next token decide.
3. **No merging.** Two threads that arrive at the same item from different sides stay two threads. A textbook set would hold the item once. And a card also holds the values found so far, which an item doesn't.

Following all the threads is what the _generalised_ methods do: GLR, GLL, and Earley's algorithm. Those are our nearest relatives.

Here is a grammar in which an LR parser would need to see two tokens ahead. After `a`, is it an `A` or a `B`? Our engine doesn't ask:

<!-- run -->

```js
import { alt, fix } from "./10-shared-entries.mjs";
import { rule, token, watchItems } from "./13-items.mjs";

const { S } = fix({
  S: ({ A, B }) =>
    alt(
      rule("S", "A b c", () => "first", A, token("b"), token("c")),
      rule("S", "B b d", () => "second", B, token("b"), token("d"))
    ),
  A: () => rule("A", "a", (x) => x, token("a")),
  B: () => rule("B", "a", (x) => x, token("a"))
});

watchItems(S, "abd");
```

```text
start: results []
  0: A → • a | B → • a | S → • A b c | S → • B b d
after a: results []
  1: S → A • b c | S → B • b d
after b: results []
  2: S → A b • c | S → B b • d
after d: results ["second"]
```

Two threads, until the `d` removes one of them.

### Is it "recursive ascent"?

The README of this project uses that name, and you should know that it can be disputed. [Recursive descent](../../reference/glossary.md#recursive-descent) has one function for every nonterminal, and works from the top. That was our chapter 2. [Recursive ascent](../../reference/glossary.md#recursive-ascent) has, by its usual definition, one function for every _LR state_.

We never have a function for a state. Our definitions are nonterminals, as in recursive descent. But the _values_ go upwards, as in recursive ascent. So the name describes one half of the engine well, and the other half badly. The [parsing landscape](../../explanation/parsing-landscape.md#is-it-recursive-ascent) argues for both sides.

## Exercises

**Warm-up.** Write down all the items of the rule `T → ( E )`.

<details>
<summary>Solution</summary>

`T → • ( E )`, `T → ( • E )`, `T → ( E • )`, `T → ( E ) •`. A rule with three symbols has four places for the dot. The last one never appears in our output, because it is reduced at once, in the same step.

</details>

**Core.** Predict the items after `((` in the grammar of this chapter. How many positions are there? Check it with `watchItems`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, fix } from "./10-shared-entries.mjs";
import { rule, token, watchItems } from "./13-items.mjs";

const { E } = fix({
  E: ({ E, T }) =>
    alt(
      rule("E", "T", (x) => x, T),
      rule("E", "E + T", (x) => x, E, token("+"), T)
    ),
  T: ({ E }) =>
    alt(
      rule("T", "n", (x) => x, token("n")),
      rule("T", "( E )", (_, x) => x, token("("), E, token(")"))
    )
});

watchItems(E, "((");
```

```text
start: results []
  0: T → • n | T → • ( E ) | E → • T | E → • E + T
after (: results []
  1: T → • n | T → • ( E ) | E → • T | E → • E + T | T → ( • E )
  0: E → • T | E → • E + T
after (: results []
  2: T → • n | T → • ( E ) | E → • T | E → • E + T | T → ( • E )
  1: E → • T | E → • E + T | T → ( • E )
  0: E → • T | E → • E + T
```

Three. Positions 1 and 2 have the same items. A textbook would say: the same LR state is on the stack twice.

</details>

**Stretch.** Change the grammar to right recursion, `E → T | T + E`. What does the "stack" look like after `n+n+n`, compared with left recursion? What does that mean for long inputs?

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, fix } from "./10-shared-entries.mjs";
import { rule, token, watchItems } from "./13-items.mjs";

const { E } = fix({
  E: ({ E, T }) =>
    alt(
      rule("E", "T", (x) => x, T),
      rule("E", "T + E", (x, _, y) => `(${x}+${y})`, T, token("+"), E)
    ),
  T: () => rule("T", "n", (x) => x, token("n"))
});

watchItems(E, "n+n+n");
```

```text
start: results []
  0: T → • n | E → • T | E → • T + E
after n: results ["n"]
  1: E → T • + E
after +: results []
  2: T → • n | E → • T | E → • T + E | E → T + • E
after n: results ["(n+n)"]
  3: E → T • + E
  2: E → T + • E
after +: results []
  4: T → • n | E → • T | E → • T + E | E → T + • E
  2: E → T + • E
after n: results ["(n+(n+n))"]
  5: E → T • + E
  4: E → T + • E
  2: E → T + • E
```

There is a new level for every `+`. Nothing can be reduced for good before the end. With left recursion there were at most two levels, however long the sum. That is why left recursion is not only _allowed_ here. It is _better_.

</details>

## A trap

"So it is an LR parser, and LR parsers are fast, so it is fast." The likeness is in the moves, and not in the cost. An LR parser is guaranteed to take time proportional to the length. We have no such guarantee, and the next chapter measures it.

## Explain it

In two sentences: what is an item, and where is it in the engine?

**See it.** [The machine](machine/index.html) prints the same items for any grammar. Choose the sums. A sheet with a dashed border can't get a value any more. Go to the last token, and look at the column of the `(`. All its sheets are dashed: nobody can come back to that position. The textbook parser has just taken that state off its stack.

## What breaks next

Look again at the last exercise. After each `n`, every prefix is a complete sum. So each token finishes _all_ the levels below it. [Chapter 14](14-open-problems.md) measures what that costs, and collects the other things that are still open.

## Go deeper

- [The parsing landscape](../../explanation/parsing-landscape.md) puts this engine on a map with all the other methods.
- [Engine notes](../../research/engine-notes.md#reading-it-as-lr) has the dictionary for v1.0.1.
