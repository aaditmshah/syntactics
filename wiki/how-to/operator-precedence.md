# How to parse operators with the right precedence

> Status: every example was run and typechecked on 2026-12-27.

## Use a table

`operators` takes the smallest expression and a list of levels, the **loosest first**. The operator's parser returns the function which combines the operands.

```ts
import type { Binary, Expected, Level, Parser } from "syntactics";
import {
  alt,
  between,
  fix,
  map,
  matching,
  operators,
  parse,
  text
} from "syntactics";

type Rule<A> = Parser<string, Expected<string>, A>;

const binary = (symbol: string): Rule<Binary<string>> =>
  map(() => (left, right) => `(${left}${symbol}${right})`, text(symbol));

const prefix = (symbol: string) =>
  map(() => (operand: string) => `(${symbol}${operand})`, text(symbol));

const levels: Level<string, Expected<string>, string>[] = [
  { type: "none", operator: binary("=") },
  { type: "left", operator: alt(binary("+"), binary("-")) },
  { type: "left", operator: binary("*") },
  { type: "prefix", operator: prefix("-") }
];
```

`left` is `(a-b)-c`, `right` is `a-(b-c)`, and `none` rejects `a=b=c`.

## Make the table only once

Expressions contain themselves, in parentheses. So the table needs `fix`. But `fix` calls your functions again **at every token**. If `operators` is inside, the table is rebuilt every time
(with ten levels and 800 nested parentheses, parsing took 27 ms instead of 11 ms). Let `fix` return a table which is made outside. The function is called only during parsing, when the constant exists.

```ts
const { expression } = fix<string, Expected<string>, { expression: string }>({
  expression: () => table
});

const table: Rule<string> = operators(
  alt<string, Expected<string>, string>(
    matching(/[a-z]/u, "a name"),
    between(text("("), expression, text(")"))
  ),
  levels
);

console.log(parse(expression, "a-b-c*-(d+e)=f"));
// { success: true, values: [ '(((a-b)-(c*(-(d+e))))=f)' ] }
console.log(parse(expression, "a=b=c").success);
// false
```

## Operators with more than two operands

`x BETWEEN low AND high` is a **postfix** operator which contains two expressions. Its operands must be tighter than `AND`. So make two tables: a tight one for the operands and a loose one on top of it.

```ts
const range = map(
  (_between, low, _and, high) => (value: string) =>
    `(${value} in ${low}..${high})`,
  text(" BETWEEN "),
  expression,
  text(" AND "),
  expression
);

const condition = operators(expression, [
  { type: "left", operator: binary(" AND ") },
  { type: "postfix", operator: range }
]);

console.log(parse(condition, "a BETWEEN b AND c+d AND e"));
// { success: true, values: [ '((a in b..(c+d)) AND e)' ] }
```

The first `AND` can only belong to `BETWEEN`, because `b AND c+d` isn't a tight expression. [The SQL example](../../src/examples/sql/parser.ts) does the same for `IN` and `LIKE`.

## When a table isn't enough

Write the level by hand with `fix` if both operands of an operator don't follow the table. In JavaScript `-a ** b` is an error but `a ** -b` isn't. So the left operand has no sign, the right one can have one,
and no order of the two levels says that. See `makeSpine` in [the small language](../../src/examples/minilang/parser.ts).
