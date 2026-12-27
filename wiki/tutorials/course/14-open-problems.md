# 14. What is still broken?

**You have:** a working copy of the library, and an explanation for every line. **You will build:** a safety belt. **You will be able to:** say what the library can't do, and what is new about it and what isn't.

Every chapter ended with something that breaks. So does the last one. These problems have no next chapter. Maybe you will write it.

## From memory

The last round. Take your time.

1. Tell the story of left recursion, from chapter 2 to chapter 10, in five sentences.
2. Name the thing in the engine that is a _reduce_, and the thing that is a _goto_.
3. Which failure led to each of these: the shelf, the scopes, the note, the records, the map `entries`?

<details>
<summary>Answers</summary>

1. For example: A rule that calls itself before reading never returns. So a second visitor only leaves a card. Values that come before everybody has signed must not be lost, so v1.0.1 kept them back until the sheet was final. It closed the sheet too early. Today the sheet stays open until the next token, and latecomers get what is on display.
2. The record `reduce`, and then the `concat` that it turns into.
3. The shelf: `ε | bs b` lost a parse. The scopes: an exception broke a grammar for ever, and a parse inside a parse mixed up the sheets. The note: the overflow. (It didn't cure it alone.) The records: the overflow, and a state that nobody could see. The map: threads that doubled.

</details>

## One: right recursion is quadratic

**Predict.** `r → a | a r`, on 100, 200 and 400 letters. How does the number of turns of the loop grow, compared with the left-recursive `l → a | l a`?

<!-- run -->

```js
import { array, complete } from "./helpers.mjs";
import { load } from "./tracer.mjs";

const { alt, begin, char, fix, map, next, turns } = complete(await load(10));
const { left } = fix({
  left: ({ left }) =>
    alt(
      char("a"),
      map((x, y) => x + y, left, char("a"))
    )
});
const { right } = fix({
  right: ({ right }) =>
    alt(
      char("a"),
      map((x, y) => x + y, char("a"), right)
    )
});

for (const [name, parser] of Object.entries({ left, right }))
  for (const length of [100, 200, 400]) {
    turns.length = 0;
    let state = begin(parser);
    for (let i = 0; i < length; i += 1) state = next(state.continuations, "a");
    const { length: results } = array(state.result.values);
    console.log(
      `${name}: ${length} letters, ${turns.length} turns, ${results} result`
    );
  }
```

<details>
<summary>What it prints</summary>

```text
left: 100 letters, 1405 turns, 1 result
left: 200 letters, 2805 turns, 1 result
left: 400 letters, 5605 turns, 1 result
right: 100 letters, 26757 turns, 1 result
right: 200 letters, 103507 turns, 1 result
right: 400 letters, 407007 turns, 1 result
```

Twice the letters: twice the turns on the left, and four times on the right.

</details>

You saw the reason at the end of [chapter 13](13-reading-it-as-lr.md). Every prefix is a complete sentence. So after each letter, the news runs through all the levels, down to the first. If only the last letter can complete the sentence, as in `r → b | a r`, that happens once, and the time is linear.

It can be done better. Joop Leo showed in 1991, for Earley's algorithm, how to take a short cut through such chains. Nobody has built that into this library yet.

**What to do about it:** use left recursion for lists.

## Two: a grammar can still run for ever

Chapter 11 tamed the cyclic grammar `c → c | a` with `pack`. Without `pack`, it runs until the memory is full. And you may not know that a grammar is cyclic: it can happen through three rules, one of which can match nothing.

If you parse grammars or texts that you don't control, you need a safety belt. Here is one. Remember that today's engine survives an exception. So we can count, and throw:

<!-- run -->

```js
import * as library from "./10-shared-entries.mjs";
import { complete } from "./helpers.mjs";

const { alt, bind, char, fix, map, parse, pure } = complete(library);

const budget = (limit) => {
  let left = limit;
  return {
    refill: () => {
      left = limit;
    },
    guard: (parser) =>
      bind(parser, (value) => {
        left -= 1;
        if (left < 0) throw new Error(`gave up after ${limit} values`);
        return pure(value);
      })
  };
};

const { guard, refill } = budget(1000);
const { c } = fix({ c: ({ c }) => guard(alt(c, char("a"))) });

try {
  parse(c, "a");
} catch (error) {
  console.log(error.message);
}

refill();
const { safe } = fix({
  safe: ({ safe }) =>
    guard(
      alt(
        char("a"),
        map((x, y) => x + y, safe, char("a"))
      )
    )
});
console.log(parse(safe, "aaaa"));
```

```text
gave up after 1000 values
[ 'aaaa' ]
```

Put a `guard` around the rules of each recursive nonterminal. Every endless loop in the engine has to go through one of them again and again. Choose the limit with care: a long and harmless text needs many values too.

**Your turn.** Why through one of them? Which chapter's argument do you need?

<details>
<summary>Answer</summary>

Within a step, no token is read. Without recursion, a grammar is a finite tree of parsers, and the engine goes through it and stops. To go on for ever, some nonterminal must produce values for ever. Its rules are explored only once per position ([chapter 10](10-shared-entries.md)), as long as every rule that repeats goes through one `fix`, called outside of any arrow. So the loop has to go through its _values_. That is where the guard counts.

</details>

## Three: forests are not ready while you parse

[Chapter 11](11-packing.md#the-price) showed the price of `pack`. A function that looks into a forest too early gets a wrong answer, without a warning. Can it be made safe? Perhaps by giving out a forest only when its step is over. But others at the same position may need it _before_ the step can end. Think about it. It is a good problem.

There is a smaller crack. `pack` keeps the folder of the current step _in its card_, and old states share their cards. If one of your functions goes on from an old state of the same parse, in the middle of a step, one folder can become two. No tree is lost, but there are two results where there should be one. ([Engine notes](../../research/engine-notes.md#pack-a-shared-packed-parse-forest))

## Four: messages are only as good as the labels

`expected a digit or "*" or "/" or "+" or "-"` is correct. It isn't yet _helpful_. A person would say "expected an operator". Labels belong to tokens here, and not to nonterminals. And after an error the parse is over. `parseTolerantly` skips tokens until something fits, which is a beginning.

## What is new here, and what is not

You have rebuilt a clever machine, and it would be easy to tell you that it is the first of its kind. It isn't that simple. This is what we found when we looked. We could read mostly summaries, and not the full papers, so take it as the state of a search. [Prior art](../../research/prior-art.md) has the details.

| The idea                                               | Who had it before                                     |
| ------------------------------------------------------ | ----------------------------------------------------- |
| Return all the results in a list                       | Wadler, 1985                                          |
| All alternatives side by side, one token at a time     | Claessen, 2004                                        |
| Two continuations                                      | Kiselyov and others, 2005, as one way to write LogicT |
| A list of continuations for each nonterminal           | Johnson, 1995                                         |
| Records instead of functions                           | Reynolds, 1972                                        |
| LR from combinators in a host language                 | Fredriksson's Grempa, 2010. It builds tables          |
| Left recursion, no tables, combinators, token by token | Fredriksson's `Earley` library. It isn't monadic      |

So no single part is new. What we didn't find anywhere else is this _combination_ in one small library: [monadic](../../reference/glossary.md#monad) (it has `bind`), with left recursion, reading token by token, with states that you can keep, and without tables, lookahead, or position numbers. That is worth something, and it is not the same as "the first".

There is a lesson in this. A program can be original without any original part. And if you ever feel that you have invented something, look for the person who did it in 1995. You will have an interesting conversation partner.

## A last exercise

Open an empty file. Without this course, write the engine of today: `pure`, `bind`, `map`, `alt`, `fail`, `read`, `fix`, `begin`, `next`. Start with functions, as in chapter 8, or go directly to records. If you get stuck, don't look at the code. Ask yourself what failed _before_ the thing that you have forgotten was there.

Then test it. Change the import in one of the snippets of chapter 10 to your file. When all three failures are gone, you are done.

<details>
<summary>A hint, if you want to start from functions</summary>

Chapter 8's shape works, with one map for each step. The question is how a parser gets hold of the map. Let it travel with the tray: `state = { result, continuations, entries }`. `next` begins with a new map.

<!-- run -->

```js
import { array } from "./helpers.mjs";

const pure = (value) => (k, state, m) => k(value, state, m);
const compose = (arrow, k) => (value, state, m) => arrow(value)(k, state, m);
const bind = (parser, arrow) => (k, state, m) =>
  parser(compose(arrow, k), state, m);
const alt =
  (...parsers) =>
  (k, state, m) =>
    parsers.reduce((after, p) => (later) => p(k, later, after), m)(state);
const fail = () => (_k, state, m) => m(state);
const read = (arrow) => (k, state, m) =>
  m({ ...state, waiting: { head: compose(arrow, k), tail: state.waiting } });

const concat = (list) => (value, state, m) =>
  array(list).reduce((after, k) => (later) => k(value, later, after), m)(state);

const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = (k, state, m) => {
      const { entries } = state;
      const entry = entries.get(parsers[key]);
      if (entry !== undefined) {
        entry.sheet = { head: k, tail: entry.sheet };
        return array(entry.values).reduce(
          (after, value) => (later) => k(value, later, after),
          m
        )(state);
      }
      const own = { sheet: { head: k, tail: null }, values: null };
      entries.set(parsers[key], own);
      const reduce = (value, later, after) => {
        if (later.entries === entries)
          own.values = { head: value, tail: own.values };
        return concat(own.sheet)(value, later, after);
      };
      return combinators[key](parsers)(reduce, state, m);
    };
  return parsers;
};

const empty = () => ({ results: null, waiting: null, entries: new Map() });
const cons = (value, state, m) =>
  m({ ...state, results: { head: value, tail: state.results } });
const begin = (parser) => parser(cons, empty(), (state) => state);
const next = (waiting, token) =>
  concat(waiting)(token, empty(), (state) => state);

const char = (c) => read((token) => (token === c ? pure(c) : fail()));
const { a } = fix({
  a: ({ a }) =>
    alt(
      pure("e"),
      bind(a, (x) => bind(a, (y) => bind(char("x"), () => pure(`(${x}${y}x)`))))
    )
});

let state = begin(a);
for (const token of "xx") state = next(state.waiting, token);
console.log(array(state.results).sort());
```

```text
[ '((eex)ex)', '(e(eex)x)' ]
```

That is the algorithm of the library, with the grammar that version 1.0.1 could not finish, on one page.

</details>

## Where to go from here

- **Use it.** Write a parser for a format that you need. [`src/json.ts`](../../../src/json.ts) is a complete JSON parser.
- **Read on.** [The parsing landscape](../../explanation/parsing-landscape.md) shows the other families of methods, and the [bibliography](../../research/bibliography.md) says where to read about them.
- **Change it.** The [engine notes](../../research/engine-notes.md) are for people who want to work on the engine, and the [roadmap](../../project/roadmap.md) says what is planned. You know enough now.
