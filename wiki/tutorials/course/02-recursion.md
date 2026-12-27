# 2. How can a rule mention itself?

**You have:** five functions that find every way of reading a text. **You will build:** `fix`, which lets rules mention each other. **You will be able to:** explain exactly why some grammars never finish.

## From memory

1. What does a parser return when it fails?
2. Why is the second argument of `bind` a function, and not a parser?
3. Which of these is left-recursive? `R → 1 | 1 , R` or `L → 1 | L , 1`

<details>
<summary>Answers</summary>

1. An empty list: there are no ways.
2. The next parser may depend on the value that was found.
3. `L`. It begins with itself.

</details>

## Break it

At the end of chapter 1, a list that mentions itself gave `Cannot access 'list' before initialization`. The name was needed before the thing was finished.

A common trick is to wrap it in a function, so that the name is looked up later:

<!-- run -->

```js
import { alt, char, map } from "./01-list-of-successes.mjs";

const list = () =>
  alt(
    char("1"),
    map((...v) => v.join(""), char("1"), char(","), list())
  );

try {
  list();
} catch (error) {
  console.log(String(error));
}
```

**Predict.** Does it work now?

<details>
<summary>What it prints</summary>

```text
RangeError: Maximum call stack size exceeded
```

It builds a list parser, for which it needs a list parser, for which it needs a list parser. We postponed the lookup, but not far enough.

</details>

## The idea: look the name up when there is input

When is the inner `list` really needed? Only when we have read a `1` and a `,` and there is more text to read. So a rule should be looked up **when it is run on some input**, and not when the grammar is written down.

## Build it

`fix` takes an object with one function per nonterminal. Each of these functions receives the finished parsers, by name, and returns the rules:

<!-- from: code/02-recursion.mjs -->

```js
export const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = (input) => combinators[key](parsers)(input);
  return parsers;
};
```

The important part is `(input) =>`. A parser is a function of its input, so we can hand out this small function at once. Its body, `combinators[key](parsers)`, runs only when an input arrives. By then `parsers` is complete.

Why the name? In mathematics, a _fixed point_ of a function is a value that the function gives back unchanged. `parsers` is what you get when `combinators` is given its own result. You don't need this to use it.

Here is the right-recursive list:

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./02-recursion.mjs";

const pair = (first, _comma, second) => `(${first},${second})`;

const { right } = fix({
  right: ({ right }) => alt(char("1"), map(pair, char("1"), char(","), right))
});

console.log(parse(right, "1,1,1"));
```

```text
[ '(1,(1,1))' ]
```

The result is written with brackets, so that we can see the shape of the tree.

## Trace it

One row for every time a parser is entered. `right` on `1,1`:

| Call | Parser  | Input | What happens                                           |
| ---- | ------- | ----- | ------------------------------------------------------ |
| 1    | `right` | `1,1` | Way 1: `1`, rest `,1`. Way 2 reads `1` and `,`, then … |
| 2    | `right` | `1`   | Way 1: `1`, rest nothing. Way 2 wants a `,`: out       |

So call 2 returns one way, and call 1 returns two: `1` with rest `,1`, and `(1,1)` with nothing left. Look at the _Input_ column. **It gets shorter with every call.** That is why this stops.

**Your turn.** Make the same table for the left-recursive list, `left → 1 | left , 1`, on the same input. Stop when you see what is going on.

<details>
<summary>Answer</summary>

| Call | Parser | Input | What happens                                    |
| ---- | ------ | ----- | ----------------------------------------------- |
| 1    | `left` | `1,1` | Way 1: `1`, rest `,1`. Way 2 starts with `left` |
| 2    | `left` | `1,1` | Way 1: `1`, rest `,1`. Way 2 starts with `left` |
| 3    | `left` | `1,1` | Way 1: `1`, rest `,1`. Way 2 starts with `left` |

The _Input_ column never changes. Nothing was read between one call and the next, so the third call is in exactly the same situation as the first.

</details>

## Break it again

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./02-recursion.mjs";

const pair = (first, _comma, second) => `(${first},${second})`;

const { left } = fix({
  left: ({ left }) => alt(char("1"), map(pair, left, char(","), char("1")))
});

try {
  console.log(parse(left, "1,1,1"));
} catch (error) {
  console.log(String(error));
}
```

```text
RangeError: Maximum call stack size exceeded
```

`left` calls `left` before it has read anything. The [stack](https://developer.mozilla.org/en-US/docs/Glossary/Call_stack) of JavaScript, which remembers all the functions that haven't returned yet, runs out of room.

### Couldn't we avoid left recursion?

People do. They rewrite the grammar with right recursion, and repair the tree afterwards. Here is what happens if you forget the repair. This parser calculates while it reads:

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./02-recursion.mjs";

const number = alt(...["9", "3", "2"].map((n) => map(Number, char(n))));

const { sum } = fix({
  sum: ({ sum }) =>
    alt(
      number,
      map((x, _, y) => x - y, number, char("-"), sum)
    )
});

console.log(parse(sum, "9-3-2"));
```

**Predict** the result. Remember that `9-3-2` ought to be 4.

<details>
<summary>What it prints</summary>

```text
[ 8 ]
```

It calculated `9-(3-2)`. The grammar has the wrong shape, so the meaning is wrong too.

</details>

The left-recursive rule says what we mean. It would be sad to give up the right grammar because of the way we happened to write the program. This course goes the other way: we keep the grammar, and change the program. It takes three chapters to prepare.

## Exercises

**Warm-up.** Write a parser for `S → a | ( S )` that returns the _depth_: 0 for `a`, 2 for `((a))`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./02-recursion.mjs";

const { s } = fix({
  s: ({ s }) =>
    alt(
      map(() => 0, char("a")),
      map((_open, depth, _close) => depth + 1, char("("), s, char(")"))
    )
});

console.log(parse(s, "a"), parse(s, "((a))"), parse(s, "((a)"));
```

```text
[ 0 ] [ 2 ] []
```

</details>

**Core.** Write `many(parser)`: zero or more of something, as an array. Use `fix`, right recursion, and `pure([])`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, char, fix, map, parse, pure } from "./02-recursion.mjs";

const many = (parser) =>
  fix({
    items: ({ items }) =>
      alt(
        pure([]),
        map((item, rest) => [item, ...rest], parser, items)
      )
  }).items;

console.log(parse(many(char("a")), ""), parse(many(char("a")), "aaa"));
```

```text
[ [] ] [ [ 'a', 'a', 'a' ] ]
```

`many` is safe as long as `parser` reads something. `many(pure(1))` overflows the stack. Can you say why, with the table?

</details>

**Stretch.** Two rules can mention each other: `a → x | b y` and `b → a z`. Is this grammar safe with our `fix`? Trace it before you try it.

<details>
<summary>Solution</summary>

No. `a` begins with `b`, and `b` begins with `a`, and nothing is read in between. This is _indirect_ left recursion. The rule to remember is not "a rule must not begin with itself". It is: **something must be read before we come back.**

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./02-recursion.mjs";

const join = (x, y) => x + y;
const { a } = fix({
  a: ({ b }) => alt(char("x"), map(join, b, char("y"))),
  b: ({ a }) => map(join, a, char("z"))
});

try {
  console.log(parse(a, "xzy"));
} catch (error) {
  console.log(String(error));
}
```

```text
RangeError: Maximum call stack size exceeded
```

</details>

## A trap

"It overflows because the input is too long." The input has five characters. The parser would overflow on an empty input too. Length has nothing to do with it. (Very long inputs _can_ overflow the stack, for a different reason. That is chapter 8.)

## Explain it

In two sentences: why does `right` stop, when `left` doesn't?

## What breaks next

We need a parser that notices "I am here again, at the same place". Noticing is the easy half: it is the same rule, and the same rest of the text. But what should the second `left` _return_? It has to give all its answers at once, and nobody has found them yet. An empty list would be a lie. It would like to say "tell me later", and a function that returns a list can't say that.

(You could begin with the lie, run the rule again with the answers it found, and repeat until there is nothing new. Some parsers do that. They need the whole text in front of them.)

So we need parsers that can wait. In [chapter 3](03-one-token-at-a-time.md) they learn to wait for a token, for a reason of its own. In chapter 5 they will wait for each other.
