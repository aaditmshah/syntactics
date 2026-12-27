# Friction: grammars

What got in the way while writing [the grammar examples](../../src/examples/), the most important first. Every reproduction was run on 2026-12-27 against the engine with `pack`. Nothing here has been fixed in the library.

The snippets assume `import * as S from "syntactics"` and `const { alt, bind, fail, fix, fold, map, pack, parse, pure, read, text } = S`.

## Bugs

### 1. `src/grammars.test.ts` sometimes exhausts the memory

It draws random grammars, excludes the cyclic ones, and lists every derivation. But a non-cyclic grammar can have an enormous number of them. The generator can produce this one, which has 1,594,323 derivations of the _empty_ text:

```text
0 → 1 1 1 | 1 1 1 | 1 1 1        1 → 2 2 2 | 2 2 2 | 2 2 2        2 → ε | ε | ε
```

Before `pack` was merged, the worst grammar in 300 seeds of 2,000 runs had 2.3 billion derivations of its input's prefixes. One of our 25 isolated runs crashed with a 900 MB heap. Without a limit, one Jest worker reached 8 GB. The test now has a second property which lists derivations, and we haven't measured it.
**Suggestion:** count the derivations first, with memoization, and skip grammars which have more than a few thousand. Also fix the seed in CI.

### 2. An error can be lost

`fail` belongs to the token which was just read. If any other thread survives that token, the error is dropped. So a check after a `fold` never gets to report:

```ts
const spaces = fold(text(" "), 0, (n) => n + 1);
const p = bind(spaces, (n) =>
  n > 1 ? text("x") : fail({ expected: "two spaces", received: `${n}` })
);
parse(p, " x"); // only says that it expected " "
```

**Workaround:** `read((received) => fail(…))`, which fails at the next token. **Suggestion:** a combinator for this.

### 3. The error which matters is buried

All errors of a position are equal. In our XML parser, `<a b='1' c='2' b='3'/>` gives nine errors at the last quote. Eight say which character could have come instead. One says that `b` is repeated. **Suggestion:** let `fail` mark an error as semantic, and list those first.

## Slow cases

### 4. Parsers which aren't made by `fix` aren't shared

Sharing goes by the identity of a nonterminal. A plain constant which is used twice at one position is run twice, and nesting makes it exponential:

```ts
let p = text("1");
for (let i = 0; i < 12; i += 1)
  p = alt(
    p,
    map(() => "1", p, text("+"))
  );
// S.begin(p) has 4,096 continuations
```

The same happens to a function which returns a parser, i.e. a nonterminal with a parameter, which is what `bind` leads to: 12,288 threads at depth 12, or 3 if the function remembers its results. **Workaround:** a `Map` or `WeakMap` by hand, as in `indentation.ts` and `c-typedef.ts`.
**Suggestion:** a `rule(parser)` which makes any parser a nonterminal, and a `family((argument) => parser)` which remembers.

### 5. Completion chains are quadratic, even for LL(1)

`S → ( S ) S | ε` on `()()…` completes 31,375, 125,250 and 500,500 rules for 500, 1,000 and 2,000 characters. `S → a S | a` does the same. See [the measurements](../explanation/parsing-landscape.md#does-it-handle-lrk-grammars). Leo (1991) is the known remedy. **Workaround:** left recursion, or an accumulating argument with `bind`.

### 6. `pack` doesn't split long rules

A rule with _k_ ambiguous nonterminals costs about n^(k+1): `S → S S S | a` completes 480,200 rules for 97 tokens and `S → S S | a` 152,096, but the exponents are 4 and 3. **Workaround:** a packed nonterminal for every prefix of the rule.

### 7. Functions run for every prefix

`bind(fold(text("a"), 0, (n) => n + 1), f)` calls `f` with 0, 1, 2, 3 and 4 for `aaaa`. The same goes for `map`, so `many` copies its array once per item. We had to move the conversion of a list to an array out of the parser (`c-typedef.ts`). **Suggestion:** a `many` which builds a list and converts it when it's needed.

### 8. The body of `fix` runs again at every position

Building a table with `operators` inside `fix`, which recursion through parentheses requires, builds it again each time:

```ts
let built = 0;
const { e } = fix({
  e: ({ e }) => {
    built += 1;
    return S.operators(alt(text("1"), S.between(text("("), e, text(")"))), []);
  }
});
parse(e, `${"(".repeat(50)}1${")".repeat(50)}`); // built is 51
```

**Suggestion:** call each body once and keep the parser. Bodies have no arguments which change.

## Missing combinators

### 9. No lookahead, so no word boundaries

Without a lexer, nothing can say "not followed by a letter". `map((_, x) => x, text("if"), name)` accepts `iffed` as `if` and `fed`. Our indentation example requires a space after a keyword, so it rejects `if(x):`, which Python accepts. **Suggestion:** `notFollowedBy(predicate)`, which only needs one token.

### 10. No positions

A function given to `map` can't know where its value started. Syntax trees need this for messages. With a lexer, tokens can carry offsets, but then `parse` reports the index of a _token_, and every caller converts it (see `parseC`). **Suggestion:** a parser which returns the current index.

### 11. No way to delay a parser

A recursive function which returns a parser calls itself for ever while the grammar is being built:

```ts
const list = () =>
  alt(
    pure(null),
    map(() => null, text("("), list(), text(")"))
  );
list(); // Maximum call stack size exceeded
```

**Workaround:** wrap it in `bind` after a token. **Suggestion:** `lazy(() => parser)`, or `family` from point 4.

### 12. Forests come without tools

Everyone who uses `pack` must write the same memoized walk to count, choose or list, and must remember that a cyclic forest never ends. A `map` or `bind` over a forest silently sees part of it: `bind(pack(alt(text("a"), text("a"))), (f) => …)` sees one alternative of two. **Suggestion:** an opaque type which can only be opened after parsing, and a `foldForest`.

## Awkward types

### 13. `alt` needs its types spelled out

If the branches of a union have different types, inference takes the first one and rejects the others. So the examples are full of `alt<string, Expected<string>, Statement>(…)`. The same goes for `fix`, whose types can never be inferred. **Suggestion:** infer `alt` from a tuple of parsers, as the union of their results.

### 14. The error type is invariant

`Parser<string, Expected<string>, A>` can't be passed where `Parser<string, unknown, A>` is wanted, although a parser only produces errors. Every helper needs a type parameter which it doesn't use:

```ts
const helper = (parser: S.Parser<string, unknown, string>) => parser;
helper(text("a")); // type error
```

### 15. Tokens which are literals are widened

Given `p: Parser<"if" | "else", E, A>`, `parse(p, ["if"])` infers the token from the array as `string`, and then rejects `p`. **Workaround:** a function with a typed rest parameter. **Suggestion:** infer the token only from the parser.

## What worked well

- Left recursion, hidden left recursion and ambiguity needed no thought at all.
- XML, the indentation language and the C fragment all took roughly linear time: 41,007 characters of XML in 61 ms, and elements nested 4,000 deep in 81 ms (medians of three).
- The index of a failure was right every time. Twice we thought it wasn't, and the test was mistaken.
