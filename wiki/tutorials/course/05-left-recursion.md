# 5. What if I am already looking for one?

**You have:** parsers that carry a card. **You will build:** a `fix` that survives left recursion. **You will be able to:** explain how a rule can wait for itself.

This is the centre of the course. The new code is about ten lines. The change in how you think about a rule is bigger.

## From memory

1. What is a continuation?
2. In chapter 4's `alt`, all parsers get the same continuation. What does that mean for their values?
3. What does the tray (the state) hold?

<details>
<summary>Answers</summary>

1. A function that says what to do with a value once it is known.
2. They all go to the same place, whoever finds them.
3. The results found at this position, and the reads that wait for the next token.

</details>

## Break it

You saw it at the end of chapter 4: `begin(list)` overflows the stack for `list → 1 | list , 1`, before any token has been read. Let us watch it fall. This `fix` tells us when it enters a rule, and gives up after three times:

<!-- run -->

```js
import { alt, begin, char, map } from "./04-continuations.mjs";

let entered = 0;
const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = (continuation, state) => {
      entered += 1;
      console.log(`looking for a ${key}`);
      if (entered === 3) throw new Error("I give up");
      return combinators[key](parsers)(continuation, state);
    };
  return parsers;
};

const { list } = fix({
  list: ({ list }) =>
    alt(
      char("1"),
      map((...v) => v.join(""), list, char(","), char("1"))
    )
});

try {
  begin(list);
} catch (error) {
  console.log(error.message);
}
```

```text
looking for a list
looking for a list
looking for a list
I give up
```

Read the output as a conversation. "I need a list." — "To find a list, I need a list." — "To find a list, I need a list."

## Try it first

Take ten minutes with paper. Imagine that you are the second one who asks for a list, at the same position. Somebody is already looking for one. What do you _really_ need? What would you say to them?

<details>
<summary>Hint 1</summary>

Would you find anything that the first one doesn't find? You are at the same position, with the same rules.

</details>

<details>
<summary>Hint 2</summary>

You have a card. It says what you will do with a list. Who could make use of that card?

</details>

## The idea: sign up, and leave

> **The desk.** Every nonterminal has a **desk** in the office. If you need a list, you go to the list desk. The first one who comes starts the search. If you come later, and the search is already going on, you don't start another. You put your card on the **sign-up sheet** and leave. When a list is found, _everybody_ on the sheet gets it.

The search for a list needs a list itself. So one of the cards on the sheet belongs to the search itself. That is fine. It leaves its card, like everybody else, and it doesn't wait at the desk.

A continuation on the sheet is called a [consumer](../../reference/glossary.md#consumer). While a rule is being explored, it is [in progress](../../reference/glossary.md#in-progress).

**Entering a rule no longer means "do this". It means "let me know".** That is the change.

## Build it

The whole of [`05-left-recursion.mjs`](code/05-left-recursion.mjs):

<!-- from: code/05-left-recursion.mjs -->

```js
export const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators)) {
    let waiting = null;
    parsers[key] = (continuation, state) => {
      if (waiting !== null) {
        waiting.push(continuation);
        return state;
      }
      const consumers = [continuation];
      waiting = consumers;
      const result = combinators[key](parsers)(
        (value, later) =>
          consumers.reduce((acc, consumer) => consumer(value, acc), later),
        state
      );
      waiting = null;
      return result;
    };
  }
  return parsers;
};
```

Piece by piece:

1. `waiting` is the sign-up sheet of this desk. `null` means that nobody is searching now.
2. If there is a sheet, sign it: `waiting.push(continuation)`. Return the tray as it was. That is the end of the infinite loop.
3. Otherwise we are the first. Make a sheet with our own card on it, and put it on the desk.
4. Explore the rules: `combinators[key](parsers)`. They get a special card. It says: **"give this value to everybody on the sheet."** `reduce` passes the tray from one consumer to the next.
5. The exploration is over: every branch has found a value, or failed, or is waiting for a token. Take the sheet off the desk, so that the next visitor starts a new search. That will be at a later position, and a list which starts _there_ is a different list.

There are two names for the sheet, and that is on purpose. `waiting` is what lies on the desk now. `consumers` is this particular sheet. The special card remembers `consumers`, so it works for ever, even after the desk has been cleared.

## Trace it

Take `list → 1 | list , 1`. Here is all that happens at position 0, before any token. The tray is empty at the start.

| Event                                                          | Sheet of `list` | Reads waiting |
| -------------------------------------------------------------- | --------------- | ------------- |
| `begin` comes to the desk, with card C0: "it is a result"      | C0              |               |
| Rule 1 waits for `1`. Its card: "give it to the whole sheet"   | C0              | `1`           |
| Rule 2 needs a list first. It comes to the desk with card C1   | C0              | `1`           |
| Somebody is searching already. It signs, and leaves            | C0, C1          | `1`           |
| Exploration over. The desk is cleared, the sheet is remembered | C0, C1          | `1`           |

C1 says: "when you have a list, read `,` and `1`, make a pair, and **give that to the whole sheet**." Of course it says that: a pair made by rule 2 is a list.

Where is C1 in the code? `fix` runs the rules with the special card, `(value, later) => consumers.reduce(…)`. Rule 2 is a `map`, and `map` is made of `bind`s. The first `bind` writes a new card, "then go on with `,`", and _with that card_ it comes to the desk. That is C1. The chain of cards behind it ends at the special card.

Then the tokens come:

| Position | Token | What happens                                      | Results     | Reads waiting |
| -------- | ----- | ------------------------------------------------- | ----------- | ------------- |
| 1        | `1`   | `1` is a list. C0: a result. C1: wait for `,`     | `1`         | `,`           |
| 2        | `,`   | C1 goes on: wait for `1`                          | none        | `1`           |
| 3        | `1`   | `(1,1)` is a list. C0: a result. C1: wait for `,` | `(1,1)`     | `,`           |
| 4        | `,`   | as at position 2                                  | none        | `1`           |
| 5        | `1`   | `((1,1),1)` is a list. C0 and C1 again            | `((1,1),1)` | `,`           |

Find the row where the loop _turns_. We never wrote a loop that goes round once for every `,1`. The value of rule 2 goes to the sheet, and C1, which belongs to rule 2, is on that sheet. So the search feeds itself, one round for every `,1`.

The desk was visited twice in the whole parse, both times at position 0.

<!-- run -->

```js
import * as engine from "./05-left-recursion.mjs";
import { watch } from "./helpers.mjs";

const { alt, char, fix, map } = engine;
const { list } = fix({
  list: ({ list }) =>
    alt(
      char("1"),
      map((x, _, y) => `(${x},${y})`, list, char(","), char("1"))
    )
});

watch(engine, list, "1,1,1");
```

```text
start     results [], reads waiting 1
after 1   results ["1"], reads waiting 1
after ,   results [], reads waiting 1
after 1   results ["(1,1)"], reads waiting 1
after ,   results [], reads waiting 1
after 1   results ["((1,1),1)"], reads waiting 1
```

**Your turn.** Trace `s → a | s b` on the input `abb`. Write both tables.

<details>
<summary>Answer</summary>

| Event                                                        | Sheet of `s` | Reads waiting |
| ------------------------------------------------------------ | ------------ | ------------- |
| `begin` comes with C0                                        | C0           |               |
| Rule 1 waits for `a`                                         | C0           | `a`           |
| Rule 2 signs with C1: "read `b`, join, give it to the sheet" | C0, C1       | `a`           |
| The desk is cleared                                          | C0, C1       | `a`           |

| Position | Token | Results | Reads waiting |
| -------- | ----- | ------- | ------------- |
| 1        | `a`   | `a`     | `b`           |
| 2        | `b`   | `ab`    | `b`           |
| 3        | `b`   | `abb`   | `b`           |

</details>

**See it.** Open [`machine/index.html`](machine/index.html) in a browser. It starts with the list from above. Before you press _Next token_, say which rules will be found, and who will wait. Then press one of the rules that were found: the desk where its value goes lights up. For `list` it's always the desk at the start.

## Where the picture is wrong

A sign-up sheet in a real office is used once. You get your thing, and you are crossed off. Ours is never used up. C1 received three lists above, one after the other. A consumer is told about _every_ value, for as long as the parse goes on.

It is also not a queue. Nobody is served first while the others wait. Everybody gets every value.

## Exercises

**Warm-up.** Parse `9-3-2` with a left-recursive rule that calculates while it reads. In chapter 2 the answer was 8.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./05-left-recursion.mjs";

const number = alt(...["9", "3", "2"].map((n) => map(Number, char(n))));

const { sum } = fix({
  sum: ({ sum }) =>
    alt(
      number,
      map((x, _, y) => x - y, sum, char("-"), number)
    )
});

console.log(parse(sum, "9-3-2"));
```

```text
[ 4 ]
```

Four, as it should be. The grammar says what we mean, and the program does what the grammar says.

</details>

**Core.** In chapter 0 you counted the trees of `1,1,1,1` for the grammar `s → 1 | s , s`. This grammar begins _and_ ends with itself. How many cards are on the sheet at position 0? Check your five trees.

<details>
<summary>Solution</summary>

Two: C0, and the card of the _first_ `s` in `s , s`. The second `s` is entered later, after a comma, with a new sheet.

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./05-left-recursion.mjs";

const { s } = fix({
  s: ({ s }) =>
    alt(
      char("1"),
      map((x, _, y) => `(${x},${y})`, s, char(","), s)
    )
});

for (const tree of parse(s, "1,1,1,1")) console.log(tree);
```

```text
(((1,1),1),1)
((1,1),(1,1))
((1,(1,1)),1)
(1,((1,1),1))
(1,(1,(1,1)))
```

</details>

**Stretch.** The indirect case from chapter 2 was `a → x | b y`, `b → a z`. Which cards are on which sheet at position 0? Does `xzyzy` work?

<details>
<summary>Solution</summary>

`begin` comes to desk `a` with C0. Rule 2 of `a` goes to desk `b`, with a card that says "read `y`, then it is an `a`". The rule of `b` goes to desk `a`, which is busy, and signs: "read `z`, then it is a `b`". So sheet `a` has two cards, and sheet `b` has one.

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./05-left-recursion.mjs";

const { a } = fix({
  a: ({ b }) =>
    alt(
      char("x"),
      map((p, q) => `a(${p}${q})`, b, char("y"))
    ),
  b: ({ a }) => map((p, q) => `b(${p}${q})`, a, char("z"))
});

console.log(parse(a, "xzyzy"));
```

```text
[ 'a(b(a(b(xz)y)z)y)' ]
```

</details>

## A trap

"The second visitor gets the result of the first one." There is no result yet, and that is the whole point. If you find yourself asking "but what does it return?", go back to "[who gets the value?](04-continuations.md#a-trap)".

## Explain it

In two sentences: a rule that needs itself no longer runs for ever. Why not?

## What breaks next

Try a list that may be empty: `bs → ε | bs b`, which is zero or more `b`s. Then the same grammar, with its two rules swapped:

<!-- run -->

```js
import { alt, char, fix, map, parse, pure } from "./05-left-recursion.mjs";

const more = (bs) => map((x, y) => x + y, bs, char("b"));
const one = fix({ bs: ({ bs }) => alt(pure(""), more(bs)) });
const two = fix({ bs: ({ bs }) => alt(more(bs), pure("")) });

console.log(parse(one.bs, "bb"), parse(two.bs, "bb"));
```

```text
[] [ 'bb' ]
```

The order of the rules should not matter, and here it does. Our engine has lost a parse. [Chapter 6](06-empty-values.md) finds it.

## Go deeper

- Mark Johnson published this idea in 1995: a list of continuations for every nonterminal at every position. See [prior art](../../research/prior-art.md#the-mechanism-of-fix), which also says how that method differs from ours.
