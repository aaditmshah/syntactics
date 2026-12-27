# 12. Would you give it to a user?

**You have:** the engine of today's library. **You will build:** a calculator with good error messages, and an editor that remembers. **You will be able to:** use the library for something real.

After eleven chapters under the bonnet, it is time to drive.

## From memory

1. What do `result` and `continuations` look like when the input stopped too early?
2. Which grammar shape makes `9-3-2` come out as 4?
3. When may you look inside a forest?

<details>
<summary>Answers</summary>

1. `result` is a failure without errors, and `continuations` is not `null`: somebody is still waiting. ([Chapter 7b](07b-errors.md))
2. Left recursion: `sum → sum - number`.
3. When the parse is over.

</details>

## Break it

Here is the smallest driver that seems to work. It feeds the tokens until nobody is waiting any more, and returns the result. The parser reads a sum in brackets:

<!-- run -->

```js
import { begin, map, next } from "./10-shared-entries.mjs";
import { char, sum } from "./12-calculator.mjs";
import { array } from "./helpers.mjs";

const run = (parser, input) => {
  let state = begin(parser);
  for (const token of input) {
    if (state.continuations === null) break;
    state = next(state.continuations, token);
  }
  return state.result.success ? array(state.result.values) : "error";
};

const brackets = map((_open, x, _close) => x, char("("), sum, char(")"));

console.log(run(brackets, "(1+2)"));
console.log(run(brackets, "(1+2"));
console.log(run(brackets, "(1+2)*3"));
```

**Predict** all three lines.

<details>
<summary>What it prints</summary>

```text
[ 3 ]
error
[ 3 ]
```

The last one is terrible. The answer is not "error", and it isn't 9. The parser had read a complete sentence, `(1+2)`, and nobody was waiting. So the driver left the loop, and never mentioned that there was more.

</details>

The engine did nothing wrong. It said "I have a result here" and "nobody wants another token", and both are true. The driver has to put this together with what it alone knows: **there are tokens left**. Those are called [trailing input](../../reference/glossary.md#trailing-input).

This happened in the real library. The driver in the README of version 1.0.1 had this mistake.

## The idea: a parse can end in four ways

|                      | Somebody is waiting                                   | Nobody is waiting                                        |
| -------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| **No tokens left**   | Success, if there is a result. If not: **incomplete** | Success, if there is a result. If not: **rejected**      |
| **There are tokens** | Go on                                                 | **Trailing**, if there is a result. If not: **rejected** |

- **Rejected:** the last token was of no use to anybody. The errors say what was wanted instead.
- **Incomplete:** so far so good, but it can't end here.
- **Trailing:** it was complete, and then something came after it.

These are three different messages to a user. Only the driver can tell them apart.

### What should have come next?

For _rejected_, `fail` gave the reasons. But when the input is incomplete, nobody has failed! There are only waiting reads, and all they hold is a function. We can't ask a function what it is waiting for.

So the user tells us. This is the last word in the engine that we haven't explained: the [label](../../reference/glossary.md#label).

<!-- from: ../../../src/parsers.js -->

```js
const read = (arrow, label = null) => ({ case: "read", arrow, label });
```

`read` passes it on to the card that it puts on the tray:

<!-- from: ../../../src/parsers.js -->

```js
      case "read": {
        const { arrow, label } = closure;
        const {
          continuation,
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result,
            continuations: {
              head: { case: "compose", arrow, continuation, label },
              tail: continuations
            }
          }
        };
        continue;
      }
```

`bind` makes `compose` records too. They don't wait for tokens, so they have no label. The field is there all the same, so that all records of one kind look alike:

<!-- from: ../../../src/parsers.js -->

```js
      case "bind": {
        const { parser, arrow } = closure;
        const { continuation, state, morphism } = inputs;
        closure = parser;
        inputs = {
          continuation: { case: "compose", arrow, continuation, label: null },
          state,
          morphism
        };
        continue;
      }
```

And `expectations` collects the labels of everybody who waits:

<!-- from: ../../../src/parsers.js -->

```js
// What the suspended reads are waiting for, i.e. the labels given to `read`.
const expectations = (continuations) => {
  const labels = new Set();
  for (let list = continuations; list !== null; list = list.tail)
    if (list.head.label !== null) labels.add(list.head.label);
  return [...labels];
};
```

This works only because of chapter 9. When the state was made of functions, there was nowhere to look.

(If you have the file open: what remains is the list of names at its end. **You have now read all of `src/parsers.js`.**)

<!-- from: ../../../src/parsers.js -->

```js
export {
  pure,
  bind,
  map,
  alt,
  pack,
  fail,
  read,
  fix,
  begin,
  next,
  expectations
};
```

## Build it

The finished version is [`12-calculator.mjs`](code/12-calculator.mjs). It has three parts.

### Tokens with names

One helper makes all our readers. It uses the label twice: for the error if a token doesn't fit, and for the expectation if there is no token.

<!-- from: code/12-calculator.mjs -->

```js
const satisfy = (predicate, label, convert = (token) => token) =>
  read(
    (received) => (predicate(received) ? pure(convert(received)) : fail(label)),
    label
  );

export const char = (expected) =>
  satisfy((received) => received === expected, `"${expected}"`);

export const digit = satisfy(
  (received) => "0123456789".includes(received),
  "a digit",
  Number
);
```

### The grammar

How do we say that `*` binds more tightly than `+`? By _levels_. A sum is made of products, and a product is made of factors. A `+` can't occur inside a product, unless there are brackets around it.

<!-- from: code/12-calculator.mjs -->

```js
export const { sum } = fix({
  sum: ({ sum, product }) =>
    alt(
      product,
      map((x, _, y) => x + y, sum, char("+"), product),
      map((x, _, y) => x - y, sum, char("-"), product)
    ),
  product: ({ product, factor }) =>
    alt(
      factor,
      map((x, _, y) => x * y, product, char("*"), factor),
      map((x, _, y) => x / y, product, char("/"), factor)
    ),
  factor: ({ sum, factor, number }) =>
    alt(
      number,
      map((_open, x, _close) => x, char("("), sum, char(")")),
      map((_, x) => -x, char("-"), factor)
    ),
  number: ({ number }) =>
    alt(
      digit,
      map((x, y) => 10 * x + y, number, digit)
    )
});
```

Read it aloud. "A sum is a product, or a sum plus a product, or a sum minus a product." It says what we mean, and it calculates while it reads. Five of its rules are left-recursive. Even a number is a left-recursive list of digits: `42` is the number `4`, and then the digit `2`.

### The driver

<!-- from: code/12-calculator.mjs -->

```js
export const parse = (parser, input) => {
  let state = begin(parser);
  let index = 0;
  const outcome = () => {
    const { result, continuations } = state;
    if (result.success) return { values: array(result.values) };
    if (continuations !== null)
      return {
        problem: "incomplete",
        index,
        expected: expectations(continuations)
      };
    const expected = [...new Set(array(result.errors))];
    return { problem: "rejected", index: Math.max(index - 1, 0), expected };
  };
  for (const token of input) {
    const { result, continuations } = state;
    if (continuations === null)
      return result.success
        ? { problem: "trailing", index, expected: ["the end of the input"] }
        : outcome();
    state = next(continuations, token);
    index += 1;
  }
  return outcome();
};
```

Compare it with the table of the four endings. When a token is _rejected_, we have already counted it, so the problem is at `index - 1`. (A parser can also fail before the first token. Then it is at 0.)

`report`, in the same file, turns the outcome into text.

## Run it

<!-- run -->

```js
import { map } from "./10-shared-entries.mjs";
import { char, report, sum } from "./12-calculator.mjs";

for (const input of ["9-3-2", "2*(3+4)", "1+", "1+*2", "2x"])
  console.log(report(sum, input));

const brackets = map((_open, x, _close) => x, char("("), sum, char(")"));
console.log(report(brackets, "(1+2)*3"));
```

```text
9-3-2 = 4
2*(3+4) = 14
1+
  ^ expected a digit or "(" or "-"
1+*2
  ^ expected a digit or "(" or "-"
2x
 ^ expected a digit or "*" or "/" or "+" or "-"
(1+2)*3
     ^ expected the end of the input
```

Nobody wrote these messages. They follow from the grammar, and from the labels.

## Trace it

**Your turn.** Which reads wait after `2*(3`? Go through the levels: what could continue the number, the product, the sum, the bracket? Then check.

<details>
<summary>Answer</summary>

<!-- run -->

```js
import { begin, expectations, next } from "./10-shared-entries.mjs";
import { sum } from "./12-calculator.mjs";

let state = begin(sum);
for (const token of "2*(3") state = next(state.continuations, token);
console.log(expectations(state.continuations).sort());
```

```text
[ '")"', '"*"', '"+"', '"-"', '"/"', 'a digit' ]
```

A digit continues the number. `*` and `/` continue the product. `+` and `-` continue the sum. And `)` closes the bracket. An editor could show this list as suggestions.

</details>

## An editor that remembers

In chapter 3 we complained that an editor must start from the beginning after every key. Now a state is a value that never changes. So we can keep one for every position. If the user changes something at position 6, we go on from the state at position 6:

<!-- run -->

```js
import { begin, next } from "./10-shared-entries.mjs";
import { sum } from "./12-calculator.mjs";

let steps = 0;
const states = [begin(sum)];

const edit = (position, text) => {
  states.length = position + 1;
  for (const token of text) {
    states.push(next(states.at(-1).continuations, token));
    steps += 1;
  }
  return states.at(-1).result.values.head;
};

console.log(edit(0, "1+2*3+40"), steps);
console.log(edit(6, "50"), steps);
```

```text
47 8
57 10
```

The second edit took two steps, and not eight. The library has this, for real use, as `createSession`.

## What the library has for you

You now know how to write all of these. You don't have to. They are described in the [README](../../../README.md#api-reference):

| In the library                | What it is                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `parse`                       | our driver                                                                     |
| `satisfy`, `text`…            | readers with labels                                                            |
| `many`, `fold`, `separatedBy` | left-recursive lists                                                           |
| `operators`                   | builds the levels of an expression grammar from a table                        |
| `tokenize`                    | splits text into words first, so that a token can be more than a character     |
| `createSession`               | the editor above, with a state kept only now and then                          |
| `parseTolerantly`             | skips tokens that don't fit, and goes on, so that it can report several errors |

Look into [`src/driver.ts`](../../../src/driver.ts) and [`src/combinators.ts`](../../../src/combinators.ts). They are written in TypeScript, but you will recognise everything.

## Exercises

**Warm-up.** Which of the four endings is it? `(1`, `1)`, `1+1`, and the empty input.

<details>
<summary>Solution</summary>

Incomplete, rejected, success, incomplete. `1)` is _rejected_ and not _trailing_, because somebody was still waiting after the `1`: for another digit, or an operator.

<!-- run -->

```js
import { parse, sum } from "./12-calculator.mjs";

for (const input of ["(1", "1)", "1+1", ""])
  console.log(input, parse(sum, input).problem ?? "success");
```

```text
(1 incomplete
1) rejected
1+1 success
 incomplete
```

</details>

**Core.** Add powers: `2^3` is 8. They bind more tightly than `*`, and group to the _right_: `2^3^2` is `2^(3^2)`, which is 512. Write a small grammar with `product`, `power` and `digit`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, fix, map } from "./10-shared-entries.mjs";
import { char, digit, report } from "./12-calculator.mjs";

const { product } = fix({
  product: ({ product, power }) =>
    alt(
      power,
      map((x, _, y) => x * y, product, char("*"), power)
    ),
  power: ({ power }) =>
    alt(
      digit,
      map((x, _, y) => x ** y, digit, char("^"), power)
    )
});

for (const input of ["2^3", "2^3^2", "5*2^3*2"])
  console.log(report(product, input));
```

```text
2^3 = 8
2^3^2 = 512
5*2^3*2 = 80
```

The recursion is on the right here, because that is the shape we want. Both kinds work, so the meaning can decide.

</details>

**Core.** Allow spaces between the tokens. Hint: where in the grammar should a space be allowed, so that each one can be read in _exactly one_ way?

<details>
<summary>Solution</summary>

Let spaces belong to the token _before_ them. (And what of spaces at the very beginning? They need one more rule, at the top.)

<!-- run -->

```js
import { alt, fix, map, pure } from "./10-shared-entries.mjs";
import { char, digit, report } from "./12-calculator.mjs";

const { spaces } = fix({
  spaces: ({ spaces }) =>
    alt(
      pure(null),
      map(() => null, spaces, char(" "))
    )
});
const token = (parser) => map((value, _) => value, parser, spaces);

const { sum } = fix({
  sum: ({ sum, operand }) =>
    alt(
      operand,
      map((x, _, y) => x + y, sum, token(char("+")), operand)
    ),
  operand: () => token(digit)
});

console.log(report(sum, "1 +  2+3 "));
```

```text
1 +  2+3  = 6
```

If you allow spaces before _and_ after each token, a space between two tokens can be read in two ways. Then you get the same result several times.

</details>

**Stretch.** "`x` has no value" is an error which the grammar can't see. Extend the calculator with a table of variables, so that an unknown name is a parse error at the right place. Which function do you need: `map` or `bind`?

<details>
<summary>Solution</summary>

In general `bind`: whether to go on depends on the value of the name. For names of one letter, the arrow of `read` can decide by itself, since `read` gets a value and returns a parser, exactly as `bind` does:

<!-- run -->

```js
import { alt, fail, fix, map, pure, read } from "./10-shared-entries.mjs";
import { char, report } from "./12-calculator.mjs";

const variables = new Map([
  ["x", 5],
  ["y", 7]
]);
const variable = read(
  (name) =>
    variables.has(name)
      ? pure(variables.get(name))
      : fail(`a variable (there is no ${name})`),
  "a variable"
);

const { sum } = fix({
  sum: ({ sum }) =>
    alt(
      variable,
      map((a, _, b) => a + b, sum, char("+"), variable)
    )
});

console.log(report(sum, "x+y"));
console.log(report(sum, "x+z"));
```

```text
x+y = 12
x+z
  ^ expected a variable (there is no z)
```

</details>

## A trap

"If the engine has a result, the parse has succeeded." A result says that the tokens _so far_ are a sentence. The engine doesn't know if there are more.

## Explain it

In two sentences: why can the engine not detect trailing input by itself?

## What breaks next

Nothing. But we have a gap in our understanding. People who know about parsing say that an engine like this is related to "LR parsers". Yet everything we built was cards and sheets. [Chapter 13](13-reading-it-as-lr.md) opens the state of a parse once more, and finds something there that was invented in 1965.
