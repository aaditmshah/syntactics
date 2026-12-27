# How to resolve the dangling `else`

> Status: every example was run and typechecked on 2026-12-27.

This grammar has two parses for `if if a else a`, because the `else` can belong to either `if`. The library returns both.

```ts
import type { Expected } from "syntactics";
import { alt, fix, map, parse, text } from "syntactics";

const naive = fix<string, Expected<string>, { statement: string }>({
  statement: ({ statement }) =>
    alt<string, Expected<string>, string>(
      text("a"),
      map((_if, then) => `[if ${then}]`, text("if "), statement),
      map(
        (_if, then, _else, otherwise) => `[if ${then} else ${otherwise}]`,
        text("if "),
        statement,
        text(" else "),
        statement
      )
    )
});

console.log(parse(naive.statement, "if if a else a"));
// { success: true, values: [ '[if [if a] else a]', '[if [if a else a]]' ] }
```

There is no setting which prefers one of them. Put the rule in the grammar. An `else` belongs to the nearest `if`. In other words, **a statement between an `if` and its `else` never ends with an `if` which has no `else`**. So split the statements:

- `closed`: every `if` has its `else`;
- `open`: it ends with an `if` which has no `else`.

```ts
const { statement } = fix<
  string,
  Expected<string>,
  { closed: string; open: string; statement: string }
>({
  statement: ({ closed, open }) => alt(closed, open),
  closed: ({ closed }) =>
    alt<string, Expected<string>, string>(
      text("a"),
      map(
        (_if, then, _else, otherwise) => `[if ${then} else ${otherwise}]`,
        text("if "),
        closed,
        text(" else "),
        closed
      )
    ),
  open: ({ closed, open, statement }) =>
    alt(
      map((_if, then) => `[if ${then}]`, text("if "), statement),
      map(
        (_if, then, _else, otherwise) => `[if ${then} else ${otherwise}]`,
        text("if "),
        closed,
        text(" else "),
        open
      )
    )
});

console.log(parse(statement, "if if a else a"));
// { success: true, values: [ '[if [if a else a]]' ] }
console.log(parse(statement, "if if a else a else a").success);
// true
```

## Other statements

Every statement which _ends_ with another statement, e.g. `while (x) …` and `for (…) …`, needs one closed and one open version, which end with a closed and an open statement respectively. If you forget one, then `if (a) while (b) if (c) d; else e;` has two parses again.
Statements which end with a token, such as a block or `a;`, are always closed.

[The small language](../../src/examples/minilang/parser.ts) has loops too. It shares the start of the statement (`ifHead` and `loopHead`) between the versions.

Then [check that the grammar is unambiguous](check-for-ambiguity.md).
