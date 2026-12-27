# 11. How do you hold a million trees?

**You have:** an engine that explores every nonterminal once per position. **You will build:** `pack`, which returns one value for all the ways of reading the same tokens. **You will be able to:** count 680,425,371,729,975,800,390 trees, and say what the trick costs.

## From memory

1. What is an entry, and how long can others sign it?
2. What does `case "concat"` do?
3. What does it mean that a grammar is ambiguous?

<details>
<summary>Answers</summary>

1. The record of a nonterminal at one position: its sheet, and the values on display. Until the next token.
2. It gives one value to every continuation in a list.
3. Some sentence has more than one parse tree.

</details>

## Break it

At the end of chapter 10, `s → a | s s` had 1, 1, 2, 5, 14, 42, 132, 429, 1,430 and 4,862 results, for one to ten letters. They are called the Catalan numbers. **Predict** roughly how much the number grows with each further letter.

About three times here, and later almost four times. A computer that is twice as fast buys you half a letter.

And there is something worse. This grammar looks silly, but you can write it by accident: `c → c | a`. A `c` can be a `c`:

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, parse } = complete(library);
let steps = 0;
const { c } = fix({
  c: ({ c }) =>
    alt(
      char("a"),
      map((x) => {
        steps += 1;
        if (steps > 1000) throw new Error("1,000 trees for one letter");
        return `(${x})`;
      }, c)
    )
});

try {
  parse(c, "a");
} catch (error) {
  console.log(error.message);
}
```

```text
1,000 trees for one letter
```

`a`, `(a)`, `((a))`, and so on for ever. Such a grammar is [cyclic](../../reference/glossary.md#cyclic-grammar). Infinitely many trees can't be listed at all.

## The idea: one folder for the same tokens

Think of `aaaa` as `s s`. The left `s` could be the first three letters. Those three have two trees. Whichever it is, _what comes after is the same_. Yet we go through all of it twice.

When are two values interchangeable? When they come from the **same nonterminal**, and cover the **same tokens**: the same start and the same end.

Now look at the machine. An entry belongs to one nonterminal at one position. Its rules are explored once, with one card. So all the values that arrive at _that_ card have the same start. And two values that arrive **in the same step** have the same end: here, now.

> **The folder.** When the first value comes, put it in a **folder**, and send the _folder_ on its way. If another value arrives in the same step, don't send anything. Find the folder, and put the value in it. The folder may be far away by now. That doesn't matter.

A folder is called a [forest](../../reference/glossary.md#forest), because it holds many trees: `{ alternatives: [ … ] }`.

This could not have been built on version 1.0.1. There, two visitors at the same position could explore the rules twice, with two different cards. "The same card" didn't mean "the same place". Sharing the entries made it true.

## Build it

There is a parser, `pack`, and a continuation, `collect`. In the library:

<!-- from: ../../../src/parsers.js -->

```js
const pack = (parser) => ({ case: "pack", parser });
```

<!-- from: ../../../src/parsers.js -->

```js
      case "pack": {
        const { parser } = closure;
        const { continuation, state, morphism } = inputs;
        const collector = { case: "collect", continuation };
        closure = parser;
        inputs = { continuation: collector, state, morphism };
        continue;
      }
```

`pack(parser)` runs `parser` with a new card, `collect`. The card never changes. It doesn't hold the folder. We will see in a moment who does.

<!-- from: ../../../src/parsers.js -->

```js
      case "collect": {
        const { continuation } = closure;
        const { value, state, morphism } = inputs;
        // All the values of one step are different ways of parsing the same span.
        // Only the first one continues. The others join its forest, which may
        // even contain itself. This is a shared packed parse forest.
        const known = entries.get(closure);
        if (known !== undefined) {
          known.alternatives.push(value);
          closure = morphism;
          inputs = { state };
          continue;
        }
        const forest = { alternatives: [value] };
        entries.set(closure, forest);
        closure = continuation;
        inputs = { value: forest, state, morphism };
        continue;
      }
```

Read the second half first. It is the first value of this step. Make a folder, and write it down in the map `entries`, under this card. That is the map in which `fix` writes down its entries. Then send the folder to whoever wanted the value.

Now the first half. The map knows a folder for this card, so we have made one in this step already. Put the value in, and stop: `closure = morphism`. This thread ends here. That is where all the time is saved.

At the next token there is a new map. It knows no folder for this card, so a new one is made. Those values have another end.

## Trace it

`s → a | s s`, where the rules are packed: `s: ({ s }) => pack(alt(a, map(node, s, s)))`. We write `s[0,2]` for the folder of the `s` from position 0 to position 2. The input is `aaa`.

| Position | Folder made | From the value    | Added later   |
| -------- | ----------- | ----------------- | ------------- |
| 1        | `s[0,1]`    | `a`               |               |
| 2        | `s[1,2]`    | `a`               |               |
| 2        | `s[0,2]`    | `s[0,1]` `s[1,2]` |               |
| 3        | `s[2,3]`    | `a`               |               |
| 3        | `s[1,3]`    | `s[1,2]` `s[2,3]` |               |
| 3        | `s[0,3]`    | one of the two    | the other one |

**Your turn.** What are "the two" in the last row? Which folder do they both use, and in what way do they share it?

<details>
<summary>Answer</summary>

`s[0,1]` with `s[1,3]`, and `s[0,2]` with `s[2,3]`: the two trees of three letters. No folder is in both. For `aaaa`, sharing begins: one of the values of `s[0,4]` is `s[0,1]` with `s[1,4]`. This single value stands for two trees, because the folder `s[1,4]` holds two.

<!-- run -->

```js
import * as library from "./11-packing.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, pack, parse } = complete(library);
const { s } = fix({
  s: ({ s }) =>
    pack(
      alt(
        char("a"),
        map((left, right) => ({ left, right }), s, s)
      )
    )
});

const forests = parse(s, "aaa");
const show = ({ alternatives }) =>
  alternatives
    .map((tree) =>
      tree === "a" ? "a" : `(${show(tree.left)} ${show(tree.right)})`
    )
    .join(" or ");

console.log(forests.length, "forest");
console.log(show(forests[0]));
```

```text
1 forest
((a a) a) or (a (a a))
```

</details>

## Did it help?

We can't list the trees, but we can count them without listing. The trees of a pair are the trees on the left _times_ the trees on the right. The trees of a folder are the _sum_ over its alternatives. [`countTrees`](code/11-packing.mjs) does this, and remembers the count for every folder it has seen:

<!-- run -->

```js
import { countTrees } from "./11-packing.mjs";
import { array, complete } from "./helpers.mjs";
import { load } from "./tracer.mjs";

const { alt, begin, char, fix, map, next, pack, turns } = complete(
  await load(10)
);
const { s } = fix({
  s: ({ s }) =>
    pack(
      alt(
        char("a"),
        map((left, right) => ({ left, right }), s, s)
      )
    )
});

for (const length of [5, 10, 20, 40]) {
  turns.length = 0;
  let state = begin(s);
  for (let i = 0; i < length; i += 1) state = next(state.continuations, "a");
  const [forest] = array(state.result.values);
  console.log(
    `${length} letters, ${turns.length} turns, ${countTrees(forest)} trees`
  );
}
```

```text
5 letters, 248 turns, 14 trees
10 letters, 1138 turns, 4862 trees
20 letters, 6868 turns, 1767263190 trees
40 letters, 48128 turns, 680425371729975800390 trees
```

A turn is one round of the loop in `apply`. For twice as many letters there are about seven times as many turns at the end, and it goes towards eight. That is polynomial growth (with the third power of the length), and not exponential. The number of trees is a different matter.

### The grammar that defines itself

And the cyclic grammar, `c → c | a`? The first value is `a`. It goes into a folder, and the folder goes to everybody who wants a `c`. One of them is the rule `c → c`. So a `c` has been found again: the folder. It arrives at `collect`, in the same step. What happens?

**Predict** the output:

<!-- run -->

```js
import * as library from "./11-packing.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, pack, parse } = complete(library);
const { c } = fix({ c: ({ c }) => pack(alt(c, char("a"))) });

console.log(parse(c, "a"));
```

<details>
<summary>What it prints</summary>

```text
[ <ref *1> { alternatives: [ 'a', [Circular *1] ] } ]
```

The folder is put into itself, and the thread ends. A `c` is an `a`, or this very same `c`. It isn't a trick to avoid the question. It is the exact answer, in finite space.

</details>

## The price

Look again at the order of events. The folder is sent off with **one** value in it, and the others come later. Whoever opens it on the way sees only a part. Here a function tries to count while the parse is still going on:

<!-- run -->

```js
import * as library from "./11-packing.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, countTrees, fix, map, pack, parse } = complete(library);
const total = (forest) =>
  forest.alternatives.reduce((sum, tree) => sum + tree.count, 0);

const { s } = fix({
  s: ({ s }) =>
    pack(
      alt(
        map(() => ({ count: 1 }), char("a")),
        map(
          (left, right) => ({ left, right, count: total(left) * total(right) }),
          s,
          s
        )
      )
    )
});

for (const input of ["aaa", "aaaa", "aaaaa"]) {
  const [forest] = parse(s, input);
  console.log(
    input,
    "during:",
    total(forest),
    "after:",
    Number(countTrees(forest))
  );
}
```

**Predict:** are the two numbers equal?

<details>
<summary>What it prints</summary>

```text
aaa during: 2 after: 2
aaaa during: 4 after: 5
aaaaa during: 8 after: 14
```

Right at first, and then too low. A mistake like this is nasty, because small tests don't find it.

</details>

So there is a rule: **while parsing, only pass a forest on, or store it. Look inside when the parse is over.** Building a node, as in `(left, right) => ({ left, right })`, is fine.

It follows that `pack` and `bind` don't mix well. The strength of `bind` is that the next parser depends on the value. With a forest, the value isn't ready.

This is a trade, and you make it for every nonterminal. Without `pack`: every value is complete, and there can be too many. With it: there is one, and you must wait.

## Exercises

**Warm-up.** Which of these grammars profit from `pack`? `l → 1 | l , 1`, and `e → 1 | e + e`.

<details>
<summary>Solution</summary>

Only the second. The first is unambiguous: each folder would hold exactly one value.

</details>

**Core.** Write `trees(forest)`, which lists all the trees as strings. Use it on `aaaa`, _after_ the parse. For which grammar from this chapter would it never end?

<details>
<summary>Solution</summary>

<!-- run -->

```js
import * as library from "./11-packing.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, pack, parse } = complete(library);
const { s } = fix({
  s: ({ s }) =>
    pack(
      alt(
        char("a"),
        map((left, right) => ({ left, right }), s, s)
      )
    )
});

const trees = ({ alternatives }) =>
  alternatives.flatMap((tree) =>
    tree === "a"
      ? ["a"]
      : trees(tree.left).flatMap((left) =>
          trees(tree.right).map((right) => `(${left}${right})`)
        )
  );

console.log(trees(parse(s, "aaaa")[0]).sort());
```

```text
[
  '(((aa)a)a)',
  '((a(aa))a)',
  '((aa)(aa))',
  '(a((aa)a))',
  '(a(a(aa)))'
]
```

For the cyclic one, `c → c | a`. Its folder contains itself. And with this function, we have the explosion back. The forest is small only as long as you don't unfold it.

</details>

**Core.** The rule for reading `1-1-1` as a program would is "group to the left". After the parse, how could you choose this tree from the forest of `e → 1 | e - e`?

<details>
<summary>Solution</summary>

In every folder, keep the alternatives whose right side is a single `1`. That is a filter on finished folders, so it is allowed. But look at what it says: "the right side of a minus is a number". You could have written this in the grammar: `e → 1 | e - 1`. An unambiguous grammar is better than a filter, if you can find one.

</details>

**Stretch.** The first version of this code kept the folder on the card itself, together with the step in which it was made. Then the card changes. The state after a token can be continued twice, and both use the same card. How could that lose a folder?

<details>
<summary>Solution</summary>

An arrow is your code, and may do anything. Suppose that we are in the middle of a step, and the folder is on the card. An arrow now continues the _same old state_ again. The inner step writes its own folder on the card. When we come back to the outer step, its folder is gone, and the next value starts a second one. You get two forests where there should be one.

The map has no such problem, because every step has a map of its own. We made this mistake. Two reviewers found it independently, and [`pack.test.ts`](../../../src/pack.test.ts) now has a test for it.

</details>

## A trap

"`pack` picks one of the results." It picks nothing, and it loses nothing. All the ways are in the forest.

## Explain it

In two sentences: why may a value join an existing folder, and stop there?

## What breaks next

As far as the engine goes, we are done: [there is one word left](12-real-parser.md) in it which we haven't explained. But an engine is not yet a tool. Ask our `parse` about the input `1+` or `1x`, and it says `[]`. In [chapter 12](12-real-parser.md) we build something that you could give to a user.

## Go deeper

- The usual name is _shared packed parse forest_. It comes from work on generalised LR parsing by Tomita (1987, see the [bibliography](../../research/bibliography.md#parsing-foundations)). That the name comes from there is from memory.
- [`src/pack.test.ts`](../../../src/pack.test.ts) has the tests of the library.
