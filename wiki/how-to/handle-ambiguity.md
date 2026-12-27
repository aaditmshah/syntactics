# How to handle ambiguity

A grammar is ambiguous if some input can be parsed in more than one way. Syntactics never chooses for you: `parse` returns every result. This page is about finding ambiguity, and then removing, resolving or keeping it.

The example is the dangling `else`. In `if if other else other`, which `if` owns the `else`? To keep it short, `i` is `if`, `e` is `else` and `o` is any other statement.

```ts
import type { Expected, Forest, Parser } from "syntactics";
import { alt, fix, map, pack, parse, text } from "syntactics";

type CharParser<A> = Parser<string, Expected<string>, A>;

const { statement } = fix<string, Expected<string>, { statement: string }>({
  statement: ({ statement }) =>
    alt<string, Expected<string>, string>(
      text("o"),
      map((_, body) => `i(${body})`, text("i"), statement),
      map(
        (_1, body, _2, other) => `i(${body})e(${other})`,
        text("i"),
        statement,
        text("e"),
        statement
      )
    )
});

parse(statement, "iioeo"); // => { success: true, values: ["i(i(o))e(o)", "i(i(o)e(o))"] }
```

## Find it

No program can decide for every grammar whether it's ambiguous. So test for it: parse many inputs and assert that there's exactly one value. Short inputs are the best ones, because you can try them all.

```ts
const ambiguous = (parser: CharParser<unknown>, alphabet: string) => {
  const found: string[] = [];
  let inputs = [""];
  for (let length = 1; length <= 5; length += 1) {
    inputs = inputs.flatMap((init) => [...alphabet].map((x) => init + x));
    for (const input of inputs) {
      const outcome = parse(parser, input);
      if (outcome.success && outcome.values.length > 1) found.push(input);
    }
  }
  return found;
};

ambiguous(statement, "ioe"); // => ["iioeo"]
```

The order of the values isn't specified. Compare them as a set.

## Remove it from the grammar

This is the best choice if one reading is always right. Say in the grammar that only a _closed_ statement, one without a missing `else`, may come before an `else`:

```ts
const { nearest } = fix<
  string,
  Expected<string>,
  { nearest: string; open: string; closed: string }
>({
  nearest: ({ open, closed }) => alt(open, closed),
  open: ({ nearest, open, closed }) =>
    alt(
      map((_, body) => `i(${body})`, text("i"), nearest),
      map(
        (_1, body, _2, other) => `i(${body})e(${other})`,
        text("i"),
        closed,
        text("e"),
        open
      )
    ),
  closed: ({ closed }) =>
    alt<string, Expected<string>, string>(
      text("o"),
      map(
        (_1, body, _2, other) => `i(${body})e(${other})`,
        text("i"),
        closed,
        text("e"),
        closed
      )
    )
});

parse(nearest, "iioeo"); // => { success: true, values: ["i(i(o)e(o))"] }
ambiguous(nearest, "ioe"); // => []
```

For expressions, `operators` does this for you. Give it a table of operators and it builds an unambiguous grammar.

If the right reading depends on names or numbers which were parsed earlier, the grammar can depend on them too. See [how to use `bind`](parse-context-sensitive-languages.md).

## Keep all the readings, packed

Sometimes you can only choose later, for example after type checking. The number of readings can grow exponentially, so don't list them. Put `pack` around the body of the ambiguous nonterminal. All the readings
of the same tokens then become the `alternatives` of one forest.

```ts
type If = Forest<"o" | { body: If; other: If | null }>;

const { packed } = fix<string, Expected<string>, { packed: If }>({
  packed: ({ packed }) =>
    pack(
      alt<string, Expected<string>, If["alternatives"][number]>(
        text("o"),
        map((_, body) => ({ body, other: null }), text("i"), packed),
        map(
          (_1, body, _2, other) => ({ body, other }),
          text("i"),
          packed,
          text("e"),
          packed
        )
      )
    )
});

const forestOf = (input: string): If => {
  const outcome = parse(packed, input);
  if (!outcome.success) throw new Error(outcome.reason);
  return outcome.values[0];
};

forestOf("iioeo").alternatives.length; // => 2
```

### Choose after parsing

Walk through the forest and pick one alternative in each. Taking a reading without an `else` whenever there is one leaves the `else` to an `if` further in, i.e. to the nearest one.

```ts
const choose = (forest: If): string => {
  const [first, ...rest] = forest.alternatives;
  const tree =
    forest.alternatives.find((x) => x !== "o" && x.other === null) ?? first;
  if (tree === undefined || tree === "o") return "o";
  const body = `i(${choose(tree.body)})`;
  return tree.other === null ? body : `${body}e(${choose(tree.other)})`;
};

choose(forestOf("iioeo")); // => "i(i(o)e(o))"
```

### Count without listing

Forests are shared, so remember the answer for each one. Here, any 20 of 40 `if`s can own the `else`s:

```ts
const counts = new Map<If, bigint>();
const count = (forest: If): bigint => {
  let total = counts.get(forest);
  if (total !== undefined) return total;
  total = 0n;
  for (const tree of forest.alternatives)
    total +=
      tree === "o"
        ? 1n
        : count(tree.body) * (tree.other === null ? 1n : count(tree.other));
  counts.set(forest, total);
  return total;
};

String(count(forestOf(`${"i".repeat(40)}o${"eo".repeat(20)}`))); // => "137846528820"
```

## Traps of `pack`

- **Don't look inside a forest during parsing.** The first reading continues immediately, and the others are added later. A `map` or `bind` sees an incomplete list:

  ```ts
  const twice = pack(alt(text("a"), text("a")));

  let during = 0;
  parse(
    map((forest) => (during = forest.alternatives.length), twice),
    "a"
  );
  during; // => 1

  parse(twice, "a"); // => { success: true, values: [{ alternatives: ["a", "a"] }] }
  ```

- **Pack every ambiguous nonterminal.** One which isn't packed still lists its readings.
- **Put `pack` inside `fix`.** Only nonterminals are shared. A packed parser which isn't one makes a forest for each use.
- **Split long rules.** Packing merges finished nonterminals, not half-finished rules. A rule with _k_ ambiguous nonterminals takes time of about n^(k+1). If that's too slow, give the start of the rule its own packed
  nonterminal. See [the measurements](../explanation/parsing-landscape.md#what-ambiguity-costs).
- **Watch for loops.** The forest of a cyclic grammar, such as `S → S | a`, contains itself. `choose` and `count` above would never end on one.

A tested version of this example is in [grammar-classes](../../src/examples/grammar-classes/grammar-classes.ts).
