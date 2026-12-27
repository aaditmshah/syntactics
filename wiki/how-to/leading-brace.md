# How to forbid an expression from starting with some token

> Status: every example was run and typechecked on 2026-12-27.

In JavaScript, `{` starts a block and also an object. So `{}(a);` could be a block followed by `(a);`, or a call of an object. JavaScript says that a statement which is an expression can't start with `{`. It uses one token of lookahead for this.
This library has no lookahead. Say it in the grammar instead.

Only the **leftmost** operand matters: `a+{}` is fine. So build the levels with a function of the first operand. The other operands always come from the unrestricted grammar.

```ts
import type { Expected, Parser } from "syntactics";
import { alt, between, fix, many, map, parse, text } from "syntactics";

type Rule<A> = Parser<string, Expected<string>, A>;

interface Language {
  expression: string;
  plain: string;
  statement: string;
}

const name = text("a");
const object = text("{}");

const { expression, plain, statement } = fix<
  string,
  Expected<string>,
  Language
>({
  expression: () => anyExpression,
  plain: () => plainExpression,
  statement: (self) =>
    alt<string, Expected<string>, string>(
      map((value) => `[${value}]`, self.plain),
      map((items) => `block[${items.join("")}]`, block(self.statement))
    )
});

const block = (item: Rule<string>) =>
  between(text("{"), many(map((value) => value, item, text(";"))), text("}"));

/** A sum of calls. Only the start of the first call is restricted. */
const startingWith = (
  first: Rule<string>,
  rest: Rule<string>
): Rule<string> => {
  const { call } = fix<string, Expected<string>, { call: string }>({
    call: ({ call }) =>
      alt<string, Expected<string>, string>(
        first,
        map(
          (callee, value) => `${callee}(${value})`,
          call,
          between(text("("), expression, text(")"))
        )
      )
  });
  return alt(
    call,
    map((left, _plus, right) => `${left}+${right}`, call, text("+"), rest)
  );
};

const group = between(text("("), expression, text(")"));

const anyExpression: Rule<string> = startingWith(
  alt<string, Expected<string>, string>(name, object, group),
  expression
);

const plainExpression: Rule<string> = startingWith(
  alt<string, Expected<string>, string>(name, group),
  expression
);

console.log(parse(many(statement), "{}(a)"));
// { success: true, values: [ [ 'block[]', '[a]' ] ] }
console.log(parse(plain, "a+{}(a)"));
// { success: true, values: [ 'a+{}(a)' ] }
console.log(parse(many(statement), "({}(a))"));
// { success: true, values: [ [ '[{}(a)]' ] ] }
```

The same function handles arrow functions, whose body is either a block or an expression which doesn't start with `{`. See `makeSpine` in [the small language](../../src/examples/minilang/parser.ts), which builds three grammars with it.

You don't need this for `(a, b) => a` and `(a)`. They start in the same way, but one of the two stops when the next token arrives, so there is only one result.
