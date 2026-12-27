# How to check that a grammar is unambiguous

> Status: every example was run and typechecked on 2026-12-27.

An ambiguous grammar doesn't fail. It returns several values, and only for some inputs. No program can decide ambiguity for every grammar, but you can check **every short sentence**, and short sentences show most mistakes.

Parse states are persistent: `next` never changes the state which it's given. So one state can be continued with every token of an alphabet, and sentences share the work for a common prefix. A prefix which no sentence has gives a state without continuations, and is dropped immediately. That is why this is fast.

```ts
import type { Expected, Parser, ParseState } from "syntactics";
import { alt, begin, fix, map, next, text } from "syntactics";

const findAmbiguous = <T, E, A>(
  parser: Parser<T, E, A>,
  alphabet: T[],
  length: number
): T[][] => {
  const found: T[][] = [];
  const visit = (state: ParseState<T, E, A>, path: T[]): void => {
    const { result, continuations } = state;
    if (result.success && result.values.tail !== null) found.push(path);
    if (continuations === null || path.length === length) return;
    for (const token of alphabet)
      visit(next(continuations, token), [...path, token]);
  };
  visit(begin(parser), []);
  return found;
};

const { sum } = fix<string, Expected<string>, { sum: string }>({
  sum: ({ sum }) =>
    alt<string, Expected<string>, string>(
      text("a"),
      map(() => "sum", sum, text("+"), sum)
    )
});

console.log(findAmbiguous(sum, ["a", "+"], 5).map((path) => path.join("")));
// [ 'a+a+a' ]
```

## Choose small alphabets

The number of sentences grows exponentially. Instead of all the tokens, take the six or seven which could conflict, e.g. `a { } ( ) ;` for blocks and objects, or `a IN ( ) SELECT` for subqueries. Start from a fixed prefix if the conflict is deep.
[The test of the examples](../../src/examples/ambiguity.test.ts) checks ten such alphabets in about a second.

Also count the sentences, and assert that there are enough. A typing mistake in the alphabet would otherwise check nothing.

## Don't rely on random sentences

We put two known mistakes in the example grammars: `{ } ( a ) ;` with two meanings, and `SELECT a IN ( ( SELECT a ) )` with two meanings. About 10,000 random sentences found neither. Every sentence of up to 9 tokens found both.

## This doesn't find

- ambiguities which need longer sentences or other tokens;
- cyclic grammars, e.g. `many(optional(x))`. Those run out of memory. Never repeat something which can be empty.
