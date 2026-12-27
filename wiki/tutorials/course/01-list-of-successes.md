# 1. What if the first answer is the wrong one?

**You have:** grammars on paper. **You will build:** a complete parser library in five small functions. **You will be able to:** turn a grammar into a program that finds every way of reading a text.

## From memory

Answer without looking back. Then open the answer.

1. What is the difference between a token and a nonterminal?
2. Derive `aabb` from `S → ε | a S b`.
3. Why is a list grammar `L → 1 | L , 1` better for subtraction than `R → 1 | 1 , R`?

<details>
<summary>Answers</summary>

1. A [token](../../reference/glossary.md#token) is a unit of input. A [nonterminal](../../reference/glossary.md#nonterminal) is a name in the grammar. It is replaced until only tokens are left.
2. `S`, `a S b`, `a a S b b`, `a a b b`.
3. Its tree groups from the left: `(9-3)-2`.

</details>

## Break it

What is a parser, as a JavaScript value? A natural first idea: a function that takes a text, reads a beginning of it, and returns two things: the **value** it found, and the **rest** of the text. If it finds nothing, it returns `null`.

Take this grammar:

```
S → A c
A → a | a b
```

Its only sentences are `ac` and `abc`. Here it is as a program:

<!-- run -->

```js
const text = (expected) => (input) =>
  input.startsWith(expected) ? [expected, input.slice(expected.length)] : null;

const or = (first, second) => (input) => first(input) ?? second(input);

const then = (first, second) => (input) => {
  const one = first(input);
  if (one === null) return null;
  const two = second(one[1]);
  return two === null ? null : [one[0] + two[0], two[1]];
};

const s = then(or(text("a"), text("ab")), text("c"));

console.log(s("ac"));
console.log(s("abc"));
```

**Predict** both lines before you run it.

<details>
<summary>What it prints</summary>

```text
[ 'ac', '' ]
null
```

`abc` is a sentence, and the parser rejects it.

</details>

Follow it by hand. `or` tries `a`, and that works, so `or` is satisfied. The rest is `bc`. Now `then` wants a `c` and sees a `b`. It gives up. Nobody goes back to ask `or` for its second choice, because `or` has already returned. It gave away one answer and forgot that there was another.

You could write `ab` before `a`. Then this input works. But the grammar didn't say that order matters, and with bigger grammars there is often no order that works for every input.

## Try it first

Take ten minutes. How would you change what a parser _returns_, so that `or` doesn't have to choose?

<details>
<summary>Hint 1</summary>

`or` knows two answers. Why should it return only one of them?

</details>

<details>
<summary>Hint 2</summary>

If a parser can return several answers, how should it say "none"? Do you still need `null`?

</details>

## The idea: return every answer

**A [parser](../../reference/glossary.md#parser) is a function from a text to the list of all the ways of reading a beginning of it.** Each way is a pair: the value, and the rest. An empty list means failure.

This idea is old. Philip Wadler's 1985 paper on it is called "How to Replace Failure by a List of Successes", and we have borrowed the name for this chapter.

## Build it

Work in the `code` folder, in a file of your own called `my-01.mjs`. The finished version is [`01-list-of-successes.mjs`](code/01-list-of-successes.mjs). There are five functions. Later chapters bring new versions of the same five, and add only `fix` and `pack`.

**`pure`** succeeds without reading anything. There is one way to do that: here is the value, and the rest is all of the input.

<!-- from: code/01-list-of-successes.mjs -->

```js
export const pure = (value) => (input) => [[value, input]];
```

It looks useless, like the number zero. You will need it in a minute.

**`fail`** never succeeds. There are no ways at all. (The underscore in `_input` is a habit: it marks a parameter that we don't use.)

<!-- from: code/01-list-of-successes.mjs -->

```js
export const fail = () => (_input) => [];
```

**`read`** reads one token, and lets _you_ decide what to do with it. You give it a function, `accept`. It gets the token and answers with a parser: `pure(…)` for "yes, and this is the value", or `fail()` for "no".

<!-- from: code/01-list-of-successes.mjs -->

```js
export const read = (accept) => (input) =>
  input === "" ? [] : accept(input[0])(input.slice(1));
```

Look at the two calls in `accept(input[0])(input.slice(1))`. The first asks what to do, and gets a parser. The second runs that parser on the rest.

With these three we can accept one given character:

<!-- from: code/01-list-of-successes.mjs -->

```js
export const char = (expected) =>
  read((received) => (received === expected ? pure(received) : fail()));
```

**`alt`** is the repaired `or`. Ask every parser, and put all their answers in one list. `flatMap` is `map` followed by joining the lists together.

<!-- from: code/01-list-of-successes.mjs -->

```js
export const alt =
  (...parsers) =>
  (input) =>
    parsers.flatMap((parser) => parser(input));
```

**`bind`** is the repaired `then`: first one parser, and then another. The first parser may return several answers. For _each_ of them, continue with what is left:

<!-- from: code/01-list-of-successes.mjs -->

```js
export const bind = (parser, arrow) => (input) =>
  parser(input).flatMap(([value, rest]) => arrow(value)(rest));
```

The second argument is not a parser. It is a function that takes the first value and returns a parser. We call a function from a value to a parser an [arrow](../../reference/glossary.md#arrow). Why is it a function? So that the next parser can use the value that was just found, and can even depend on it. You will see a case in the exercises.

Functions like `alt` and `bind`, which take parsers and make bigger ones, are called [parser combinators](../../reference/glossary.md#parser-combinator).

### `map`: several parsers in a row

`bind` is powerful, and clumsy for the common case: "run these three, and combine their values". That is `map`, and it needs nothing new:

<!-- from: code/01-list-of-successes.mjs -->

```js
export const map = (morphism, ...parsers) => {
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(morphism(...values))
      : bind(parsers[index], (value) => iterate(index + 1, [...values, value]));
  return iterate(0, []);
};
```

Read it as a loop. If parsers are left, run the next one, and remember its value. If none is left, use `pure` to return the combined value. `morphism` is the library's word for the function that combines them. Read it as "function".

### `parse`: only complete answers

A parser reads a _beginning_ of the text. We usually want the whole text to be read, so we keep the ways where nothing is left:

<!-- from: code/01-list-of-successes.mjs -->

```js
export const parse = (parser, input) =>
  parser(input)
    .filter(([_value, rest]) => rest === "")
    .map(([value]) => value);
```

## Watch it work

<!-- run -->

```js
import { alt, char, map, parse } from "./01-list-of-successes.mjs";

const join = (...values) => values.join("");
const a = alt(char("a"), map(join, char("a"), char("b")));
const s = map(join, a, char("c"));

console.log(a("abc"));
console.log(s("abc"));
console.log(parse(s, "ac"), parse(s, "abc"));
```

**Predict** the first line. It is the heart of this chapter: what does `a` return for `abc`?

<details>
<summary>What it prints</summary>

```text
[ [ 'a', 'bc' ], [ 'ab', 'c' ] ]
[ [ 'abc', '' ] ]
[ 'ac' ] [ 'abc' ]
```

`a` found two ways. The first leads nowhere, because `c` doesn't fit `bc`. The second gives the answer. Nobody had to choose.

</details>

## Trace it

We will keep one table through the whole course, and add a column when the machine gets a new part. For now it has a row for every _way_. Here is `s` on `abc`, filled in:

| Way | Value so far | Rest | What is next | Outcome        |
| --- | ------------ | ---- | ------------ | -------------- |
| 1   | `a`          | `bc` | read `c`     | sees `b`: out  |
| 2   | `ab`         | `c`  | read `c`     | `abc`, no rest |

**Your turn.** Let `p` be `a` or `aa`. The parser `map(join, p, p)` reads two of them in a row. Make the table for the input `aaa`, with one row for every way of getting through _both_ parsers.

<details>
<summary>Answer</summary>

| Way | First `p` | Rest | Second `p`                 | Rest at the end |
| --- | --------- | ---- | -------------------------- | --------------- |
| 1   | `a`       | `aa` | `a`                        | `a`             |
| 2   | `a`       | `aa` | `aa`                       | nothing         |
| 3   | `aa`      | `a`  | `a`                        | nothing         |
| –   | `aa`      | `a`  | `aa` needs two tokens: out | –               |

<!-- run -->

```js
import { alt, char, map, parse } from "./01-list-of-successes.mjs";

const p = alt(
  char("a"),
  map((x, y) => x + y, char("a"), char("a"))
);
const two = map((x, y) => `${x} ${y}`, p, p);

console.log(two("aaa"));
console.log(parse(two, "aaa"));
```

```text
[ [ 'a a', 'a' ], [ 'a aa', '' ], [ 'aa a', '' ] ]
[ 'a aa', 'aa a' ]
```

Three ways in total. Two of them use up the input.

</details>

## Exercises

**Warm-up.** Write `digit`, a parser that accepts any one of the characters `0` to `9` and returns it as a _number_.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { fail, parse, pure, read } from "./01-list-of-successes.mjs";

const digit = read((received) =>
  "0123456789".includes(received) ? pure(Number(received)) : fail()
);

console.log(parse(digit, "7"), parse(digit, "x"));
```

```text
[ 7 ] []
```

</details>

**Core.** Close this page and write `pure`, `fail`, `read`, `bind` and `alt` from memory. Then compare. If you are stuck on `bind`, ask: what do I have, what do I want, and which list function joins lists?

**Stretch.** Write a parser that reads a digit _n_, and then exactly _n_ letters `x`. So `2xx` is fine, and `3xx` is not. You need `bind`. Could you do it with `map`?

<details>
<summary>Solution</summary>

<!-- run -->

```js
import {
  bind,
  char,
  fail,
  map,
  parse,
  pure,
  read
} from "./01-list-of-successes.mjs";

const digit = read((received) =>
  "0123456789".includes(received) ? pure(Number(received)) : fail()
);

const times = (count) =>
  map((...values) => values.length, ...Array(count).fill(char("x")));

const counted = bind(digit, times);

console.log(parse(counted, "2xx"), parse(counted, "3xx"), parse(counted, "0"));
```

```text
[ 2 ] [] [ 0 ]
```

`map` cannot do it. All its parsers are fixed before anything is read, and here the second parser depends on the first _value_. That is why the second argument of `bind` is a function.

</details>

## A trap

"A list of results means that ambiguity is solved." The list only _reports_ it. If your grammar has two readings of a text, you get two values, and choosing between them is still your job.

## Explain it

In two sentences: why does `alt` not need to know which of its parsers is the right one?

## What breaks next

The grammars in this chapter didn't mention themselves. Lists and brackets do. Try the right-recursive list from chapter 0:

<!-- run -->

```js
import { alt, char, map } from "./01-list-of-successes.mjs";

try {
  const list = alt(
    char("1"),
    map((...v) => v.join(""), char("1"), char(","), list)
  );
} catch (error) {
  console.log(String(error));
}
```

```text
ReferenceError: Cannot access 'list' before initialization
```

JavaScript works out the arguments before it calls `alt`, and one of them is `list`, which doesn't exist yet. [Chapter 2](02-recursion.md) repairs this. Then it finds a rule that no repair of that kind can save.

## Go deeper

- Wadler's paper is in the [bibliography](../../research/bibliography.md#parser-combinators). We cite it from memory and have not reread it for this course.
