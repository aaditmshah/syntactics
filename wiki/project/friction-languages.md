# Friction met while writing the language examples

> Status: found while writing [SQL](../../src/examples/sql/parser.ts) and [a small language](../../src/examples/minilang/parser.ts). Every reproduction was run on 2026-12-27 (Node 22), unless it says otherwise. Times are the best of three in one process on a shared machine, so trust the growth and not the digits.
> Nothing in the engine, the driver or the combinators was changed while writing this list.
> **Fixed since**: 2 (`expected`), 4 (string offsets), type guards in `satisfy`, `some` for `many1`, and the type of `separatedBy1`.

What worked without trouble: left recursion everywhere, `(a, b) => a` against `(a)`, joins with late `ON` clauses, `DEFAULT 1 NOT NULL` (two tokens of lookahead in LR), and contextual keywords such as `FIRST`. No engine bug was found.

In the reproductions, `text`, `many` etc. are the library's.

## Most valuable to fix

### 1. No positions

A syntax tree needs offsets, but no combinator says where a parser started or ended. The tokens know. So every morphism of both examples has to keep its first and last token, and compute a span. Optional and repeated last parts make it worse (`cover` in the SQL parser). About every node constructor has a `...spanning(first, last)`.

```ts
map((left, _plus, right) => ({ left, right }), expression, plus, term);
// Which offsets? Only `left`, `_plus` and `right` can tell, if they kept them.
```

Wanted: `spanned(parser)`, or a morphism which also receives the first and the last token.

### 2. `incomplete` and `trailing` don't say what was expected

```ts
parse(text("ab"), "a");
// { success: false, reason: "incomplete", index: 1, errors: [] }
```

This is the most common error while typing. The information exists: it's what the waiting reads would reject. Workaround: [an end token](../how-to/report-errors.md) in the input and in the grammar. It works so well that `parse` could take one as an option.

### 3. `many`, `separatedBy` and `separatedBy1` are quadratic

Every prefix is copied, because every prefix could be the result.

| `many(text("a"))` on n characters | 8,000 | 16,000 | 32,000   |
| --------------------------------- | ----- | ------ | -------- |
| `many`                            | 32 ms | 490 ms | 4,187 ms |
| `fold` to a linked list           | 2 ms  | 8 ms   | 19 ms    |

An `INSERT` of 8,000 rows takes 1.6 s, and an array of 16,000 numbers 1.1 s. The comment of `many` warns about it, but its replacement returns the wrong type. Wanted: accumulate a shared list, and make the array only when somebody asks, e.g. when the next token after the list arrives.

## Bugs and traps

### 4. The index of `parse` and the offsets of `locate` use different units

`parse` counts code points when the input is a string. `locate` and `tokenize` count UTF-16 code units. Combining them gives a wrong column after an emoji.

```ts
const input = "😀ax";
const { index } = parse(text("😀ab"), input); // 2
locate(input, index); // column 3, which is "a". The bad "x" is at column 4.
```

### 5. Repeating something which can be empty runs out of memory

```ts
parse(many(optional(text("a"), "")), "a"); // heap out of memory (300 MB)
```

This is the known problem with cyclic grammars, but a library combinator makes it very easy to write. At least the documentation of `many` and `fold` should warn.

### 6. The longest match hides an unterminated comment

```ts
tokenize([comment, slash, star, word], "/*x"); // succeeds with "/", "*", "x"
```

It's the correct behaviour of `tokenize`, but the wrong result for a language. Workaround: a rule for the unterminated comment, whose token no grammar accepts (`blockComment` in [source.ts](../../src/examples/source.ts)).
Related: a careless comment rule (`any character` in the body) silently swallows everything up to the last `*/`. See [how to lex](../how-to/lex-then-parse.md).

### 7. `tokenize` doesn't say why it failed

```ts
tokenize([string], "'abc"); // { success: false, index: 0, tokens: [] }
```

There's no difference between an unterminated string, a bad escape sequence and an unknown character. Workaround: run every rule again with `parse` and take the furthest one (`diagnoseToken`), which costs 25 lines and needs care because of point 4.

### 8. The same error is reported many times

```ts
parse(
  alt(
    a,
    map((x, _) => x, a, b)
  ),
  "x"
); // where `a` is text("a")
// errors: [{ expected: '"a"', … }, { expected: '"a"', … }]
```

After a SQL expression, more than ten operators and all the clause keywords are expected. There's no way to label a whole nonterminal, like `<?>` in Parsec (recalled, not checked). Workaround: give tokens a label for their role, and remove duplicates.

## Missing combinators

| Missing                                    | Where it was needed                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `many1`                                    | names, digits, `CASE` branches, column constraints                                        |
| keep only the last value (`second`)        | every clause which starts with a keyword: `WHERE x`, `LIMIT x`, `ELSE x`                  |
| `token(kind)` for the tokens of `tokenize` | every grammar with a lexer has to write it, with a type of its own                        |
| a lexer kit: word, number, string, comment | both lexers. Only `source.ts` shares them now                                             |
| a check for ambiguity                      | [written for the tests](../how-to/check-for-ambiguity.md); it's only 15 lines             |
| lookahead ("doesn't start with", "peek")   | `{}` as a block or an object. Workaround: [split the grammar](../how-to/leading-brace.md) |

## `operators` can't express everything

- **Sign and power.** In JavaScript, `-a ** b` is an error and `a ** -b` isn't. With the sign level looser, `2^-2` is rejected. With the sign level tighter, `-2^2` is accepted as `(-2)^2`. No order gives the usual rule. Python's rule, `-2 ** 2 = -(2 ** 2)` and `2 ** -2`, can't be expressed either (Python's rule is recalled, not checked).
- **A restricted first operand.** An expression statement can't start with `{`. `operators` uses one `atom` for every operand, so the table can't be reused, and the small language has its own copy of every level (`makeSpine`). An optional `first` atom would fix this.
- **One label for all the operators** has to be given to every operator separately.

What it does well: `BETWEEN`, `IN` and `LIKE` as postfix operators which contain expressions.

## Awkward types

Each of these was checked with `tsc` 4.9.

- `satisfy` ignores type guards, so `satisfy((t: Token): t is NumberToken => …)` still returns a `Token`.
- `alt` doesn't infer unions: `alt(map(() => 1, a), map(() => "x", b))` is an error. For syntax trees, `alt<SourceToken, Expected<SourceToken>, Expression>(…)` is needed everywhere. The examples define `one`, an `alt` with the first two types fixed.
- Literal types are lost inside a nested `alt`: `type: "block"` becomes `string` if the `alt` is an argument of `map`. An annotated return type fixes it.
- `separatedBy1` returns `A[]`. With `noUncheckedIndexedAccess`, the first item can be `undefined`, although there always is one.
- `map` infers nothing with nine or more parsers. We grouped clauses to stay below that.
- Recursion through a table needs `fix({ expression: () => table })` with a `table` defined later. `no-use-before-define` complains, although it's right.

## Slow cases

### `fix` calls the combinators at every position

The parsers are rebuilt whenever a nonterminal is entered. A combinator which calls `operators` or `many` builds new nonterminals every time.

| 800 nested parentheses, ten levels  | Time  |
| ----------------------------------- | ----- |
| `operators` inside the combinator   | 27 ms |
| `operators` outside, returned by it | 11 ms |

For flat input there was no clear difference. As an experiment on a copy, we made `fix` keep the first result of every combinator (one line: `closure.body ??= combinators[key](parsers)`). Lexing and parsing 21,600 tokens became about 10 to 15% faster, which is near the noise. It would also make `fix` with inner nonterminals safe by default, and it assumes that combinators are pure.

### The lexer takes half of the time

For 42,800 characters (21,600 tokens) of the small language, `tokenize` takes about 250 ms and the parser about the same. A character costs as much as half a token. All the rules start again at every token, including one alternative for each of 30 symbols.

### Right-recursive syntax is quadratic

This is [the known issue](../research/engine-notes.md) with completion chains (Leo 1991), and it shows in ordinary syntax:

| Length                       | 500    | 1,000  | 2,000    |
| ---------------------------- | ------ | ------ | -------- |
| `else if` chain              | 187 ms | 435 ms | 1,508 ms |
| `x => x => … x`              | 212 ms | 706 ms | 2,807 ms |
| `a = a = … x`                | 72 ms  | 218 ms | 855 ms   |
| `a + a + … x` (left, linear) | 32 ms  | 47 ms  | 79 ms    |

These lengths are unusual in code written by hand, but not in generated code. (Single runs.)
