# How to report where the input is wrong and what was expected

> Status: every example was run and typechecked on 2026-12-27. The full version is [source.ts](../../src/examples/source.ts).

`parse` gives an `index` and, only if the reason is `rejected`, the errors of every alternative. Three steps turn that into a message like `2:9: expected a name, received ";"`.

## 1. Add a token for the end of the input

If the input ends too soon, or if there are tokens left, `parse` doesn't say what was expected:

```ts
import type { Expected, Parser } from "syntactics";
import {
  locate,
  many,
  map,
  matching,
  parse,
  satisfy,
  text,
  tokenize
} from "syntactics";

console.log(parse(text("ab"), "a"));
// { success: false, reason: 'incomplete', index: 1, errors: [] }
```

Add an end token to the input and to the grammar. Then every failure is a rejected token, and the end of the input is reported like anything else.

```ts
interface Token {
  text: string;
  start: number;
}

type Rule<A> = Parser<Token, Expected<Token>, A>;

const token = (
  predicate: (value: string) => boolean,
  expected: string
): Rule<string> =>
  map(
    (received) => received.text,
    satisfy((received: Token) => predicate(received.text), expected)
  );

const complete = <A>(parser: Rule<A>): Rule<A> =>
  map(
    (value, _end) => value,
    parser,
    token((value) => value === "", "end of input")
  );
```

## 2. Convert the index into a line and a column

The index counts tokens. Take the offset of that token, and give it to `locate`.

```ts
const word = map(
  (first, rest) => [first, ...rest].join(""),
  matching(/\w/u, "a name"),
  many(matching(/\w/u, "a name"))
);

const lex = (input: string): Token[] => [
  ...tokenize(
    [map(() => null, matching(/\s/u, "a space")), word, text("="), text(";")],
    input
  ).tokens.map(({ value, start }) => ({ text: value, start })),
  { text: "", start: input.length }
];
```

(A real program must also check whether `tokenize` succeeded.)

## 3. Join the expected tokens without duplicates

Different alternatives often expect the same token.

```ts
const explain = <A>(parser: Rule<A>, input: string): string => {
  const tokens = lex(input);
  const outcome = parse(complete(parser), tokens);
  if (outcome.success) return "ok";
  const { text: received, start } = tokens[outcome.index]!;
  const { line, column } = locate(input, start);
  const expected = [...new Set(outcome.errors.map((error) => error.expected))];
  return `${line}:${column}: expected ${expected.join(" or ")}, received ${
    received || "end of input"
  }`;
};

const name = token((value) => /^\w+$/u.test(value), "a name");

const assignments = many(
  map(
    (left, _equals, right, _semicolon) => [left, right],
    name,
    token((value) => value === "=", "="),
    name,
    token((value) => value === ";", ";")
  )
);

console.log(explain(assignments, "a = b;\nb = ;"));
// 2:5: expected a name, received ;
console.log(explain(assignments, "a = b;\nb = c"));
// 2:6: expected ;, received end of input
console.log(explain(assignments, "a = b; ="));
// 1:8: expected a name or end of input, received =
```

## Keep the messages short

- Give all the binary operators the same label, `an operator`. After an expression, the grammar could otherwise list twenty symbols.
- Label by **role**, not by token. Where an expression can start, call a name, a number and `(` all `an expression`.

## Errors inside a token

`tokenize` only says where the bad token starts. To find the bad character, `parse` each rule again from there, and take the rule which reached furthest. Add `""` after the last character: rules made with `matching` reject it, so an unterminated string says what was missing too.
If the input is a string, the index counts UTF-16 code units, which is what `locate` expects. If it's an array of characters, the index counts array items. `diagnoseToken` in [source.ts](../../src/examples/source.ts) parses an array, and so it converts the index.
