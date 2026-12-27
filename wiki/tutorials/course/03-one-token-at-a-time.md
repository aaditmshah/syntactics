# 3. What if the text has not arrived yet?

**You have:** a parser that owns its input. **You will build:** a parser that is fed one token at a time. **You will be able to:** stop a parse in the middle, keep it, and continue it twice.

## From memory

1. Write the type of a chapter 1 parser in words: from what, to what?
2. In `fix`, what is the job of `(input) =>`?
3. What must happen between entering a rule and entering it again, for a parse to finish?

<details>
<summary>Answers</summary>

1. From a text to a list of pairs: a value, and the rest of the text.
2. It postpones the lookup of the rule until there is input.
3. At least one token must be read.

</details>

## Break it

Imagine an editor that checks your text while you type. After every key, there is one more character. Our parser wants a whole text, so after every key we must start again from the beginning. Let us count how many characters it reads.

<!-- run -->

```js
import { fail, fix, map, alt, parse, pure, read } from "./02-recursion.mjs";

let reads = 0;
const char = (expected) =>
  read((received) => {
    reads += 1;
    return received === expected ? pure(received) : fail();
  });

const { list } = fix({
  list: ({ list }) =>
    alt(
      char("1"),
      map((...v) => v.join(""), char("1"), char(","), list)
    )
});

for (const length of [9, 19, 39]) {
  const text = "1,".repeat(length).slice(0, length);
  reads = 0;
  for (let end = 1; end <= length; end += 1) parse(list, text.slice(0, end));
  console.log(`${length} keys, ${reads} reads`);
}
```

**Predict.** When the text gets about twice as long, how many times more reads are there?

<details>
<summary>What it prints</summary>

```text
9 keys, 70 reads
19 keys, 290 reads
39 keys, 1180 reads
```

About four times more. We throw away all the work after every key, and do it again.

</details>

What we want to say is: "here is one more character, carry on". But there is nothing to carry on _with_. When the text runs out, `read` returns an empty list, and whatever the parser was in the middle of is gone.

## The idea: turn it inside out

Until now, the parser held the text, and helped itself. Now let the _outside_ hold the text. The parser has to answer only two questions:

1. What have you found so far?
2. If I give you a token, what will you do with it?

The answers are a plain object. Let us call it a process:

```
Process = { values, reads }
```

`values` is a list of values found here. `reads` is a list of functions. Each of them takes a token and returns a new process.

This is a good moment for the picture that we will use from now on.

> **The office.** Imagine an office with a **loudspeaker**. It calls out the tokens, one at a time. Some workers are waiting for the next call. When it comes, _every_ waiting worker hears it. Some say "not for me" and leave. The others do some work, and then wait for the next call, or announce that they have found something.

Each worker is one possible way of reading the text. We call it a [thread](../../reference/glossary.md#thread). (No real threads are involved. JavaScript does the work of one after the other.) The gaps between tokens are called [positions](../../reference/glossary.md#position): position 0 is before the first token, position 1 is after it. All that happens at one position is a [step](../../reference/glossary.md#step).

## Build it

Finished version: [`03-one-token-at-a-time.mjs`](code/03-one-token-at-a-time.mjs). The five functions come back in new clothes.

`pure` has found something and waits for nothing. `fail` has nothing at all. `read` has found nothing yet and waits:

<!-- from: code/03-one-token-at-a-time.mjs -->

```js
export const pure = (value) => ({ values: [value], reads: [] });

export const fail = () => ({ values: [], reads: [] });

export const read = (accept) => ({ values: [], reads: [accept] });
```

`alt` puts two processes in one office: all the values together, and all the waiting workers together.

<!-- from: code/03-one-token-at-a-time.mjs -->

```js
export const alt = (...processes) => ({
  values: processes.flatMap(({ values }) => values),
  reads: processes.flatMap(({ reads }) => reads)
});
```

The loudspeaker is new. It calls out one token to everybody who is waiting, and puts together what becomes of them:

<!-- from: code/03-one-token-at-a-time.mjs -->

```js
export const next = (process, token) =>
  alt(...process.reads.map((accept) => accept(token)));
```

`bind` is the hard one. We have a process, and an arrow that should run on each of its values. Some values are here now. Others will come later, when the readers have read. So: **what was found continues now. What is waiting continues later.**

<!-- from: code/03-one-token-at-a-time.mjs -->

```js
export const bind = (process, arrow) =>
  alt(
    ...process.values.map(arrow),
    ...process.reads.map((accept) =>
      read((token) => {
        bind.count += 1;
        return bind(accept(token), arrow);
      })
    )
  );
```

The line with `bind.count` only counts, for an experiment below. Without it, the second part says: wait for a token, let the old worker react to it, and then `bind` the arrow to whatever comes out.

Finally, the [driver](../../reference/glossary.md#driver): the loop that holds the text and feeds it to the parser.

<!-- from: code/03-one-token-at-a-time.mjs -->

```js
export const parse = (process, input) => {
  let state = process;
  for (const token of input) state = next(state, token);
  return state.values;
};
```

It never looks at `rest`, because there is no such thing any more. A value that was found before the last token belongs to an old state, and is left behind with it.

## Trace it

The table now has one row per position. The grammar is `ab | ac`, on the input `ac`:

| Position | Token | Results | Reads waiting     |
| -------- | ----- | ------- | ----------------- |
| 0        |       | none    | two: for `a`, `a` |
| 1        | `a`   | none    | two: for `b`, `c` |
| 2        | `c`   | `ac`    | none              |

Both threads heard the `a`. Both heard the `c`, and one of them left.

**Your turn.** The grammar is `a | ab`, followed by `c`, as in chapter 1. The input is `abc`. Fill in the table.

<details>
<summary>Answer</summary>

| Position | Token | Results | Reads waiting     |
| -------- | ----- | ------- | ----------------- |
| 0        |       | none    | two: for `a`, `a` |
| 1        | `a`   | none    | two: for `c`, `b` |
| 2        | `b`   | none    | one: for `c`      |
| 3        | `c`   | `abc`   | none              |

After `a`, the first thread has a complete `A` and wants `c`. The second still needs `b`.

<!-- run -->

```js
import { alt, bind, char, next, pure } from "./03-one-token-at-a-time.mjs";

const ab = bind(char("a"), () => char("b"));
const s = bind(alt(char("a"), ab), () => bind(char("c"), () => pure("found")));

let state = s;
for (const token of "abc") {
  console.log(`before ${token}: ${state.reads.length} waiting`);
  state = next(state, token);
}
console.log(state);
```

```text
before a: 2 waiting
before b: 2 waiting
before c: 1 waiting
{ values: [ 'found' ], reads: [] }
```

</details>

Going through the text once, with all the threads side by side, is called [breadth-first](../../reference/glossary.md#breadth-first). The parser never goes back to an earlier token. The other way, following one thread to its end and then returning for the next, is called [backtracking](../../reference/glossary.md#backtracking).

It isn't free. Every waiting thread costs some work for every token, and there can be many threads.

## A reward: undo

A process is a plain value. `next` doesn't change it, it makes a new one. So you can keep an old one and continue from it again:

<!-- run -->

```js
import { alt, bind, char, next, pure } from "./03-one-token-at-a-time.mjs";

const word = (x, y) => bind(char(x), () => bind(char(y), () => pure(x + y)));

const before = next(alt(word("a", "b"), word("a", "c")), "a");
console.log(next(before, "b").values);
console.log(next(before, "c").values);
```

**Predict** the last line. Did the first `next` use up `before`?

<details>
<summary>What it prints</summary>

```text
[ 'ab' ]
[ 'ac' ]
```

Both work. A value that never changes, so that old versions stay usable, is called [persistent](../../reference/glossary.md#persistent). We will take care to keep this property to the end. It is what an editor needs when you press undo.

</details>

This is the first place where the picture of the office is too simple. Real workers can't be in two places. Here, the _same_ waiting worker heard `b` in one future and `c` in another. In the next chapter we will replace the workers by something that can be copied.

## Exercises

**Warm-up.** Chapter 1's `map` used only `pure` and `bind`. Copy it, unchanged, and check that it works with the new ones.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { bind, char, parse, pure } from "./03-one-token-at-a-time.mjs";

const map = (morphism, ...parsers) => {
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(morphism(...values))
      : bind(parsers[index], (value) => iterate(index + 1, [...values, value]));
  return iterate(0, []);
};

console.log(
  parse(
    map((x, y) => [x, y], char("a"), char("b")),
    "ab"
  )
);
```

```text
[ [ 'a', 'b' ] ]
```

It knows nothing about how a parser is made, so it doesn't mind that we changed that.

</details>

**Core.** There is no `fix` in this chapter. Yet a parser can be recursive, if it calls itself inside an arrow. Write a list of ones, separated by commas, as an ordinary function `list()`. Why does it not run for ever?

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, bind, char, parse, pure } from "./03-one-token-at-a-time.mjs";

const list = () =>
  bind(char("1"), (first) =>
    alt(
      pure([first]),
      bind(char(","), () => bind(list(), (rest) => pure([first, ...rest])))
    )
  );

console.log(parse(list(), "1,1,1"));
```

```text
[ [ '1', '1', '1' ] ]
```

The inner `list()` is inside a function which runs only after a `,` has been read. Something is read before we come back.

</details>

**Stretch.** JavaScript already has functions that can pause: generators. So why not write each thread as a generator? Try to make one pause, and then continue it from the same place twice, once with `b` and once with `c`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
const thread = (function* () {
  const first = yield;
  const second = yield;
  return first + second;
})();

thread.next();
thread.next("a");
console.log(thread.next("b"));
console.log(thread.next("c"));
```

```text
{ value: 'ab', done: true }
{ value: undefined, done: true }
```

A generator can be continued only once from each place. It moves, and its past is gone. Our process stays where it is, because it is only functions and lists.

</details>

## A trap

"The parser reads the token in `read`." It doesn't read anything. `read` leaves a function behind and stops. The driver calls that function when there is a token. The parser no longer _does_ things to the text. Things are done to the parser.

## Explain it

In two sentences: what are the two things in a process, and who uses each of them?

## What breaks next

We hoped that the work per token would now be constant. Let us count how often the function inside `bind` runs. The parser reads `aaa…`, with `bind`s nested to the left: `bind(bind(bind(a, …), …), …)`.

<!-- run -->

```js
import { bind, char, next } from "./03-one-token-at-a-time.mjs";

const nest = (depth) =>
  depth === 0 ? char("a") : bind(nest(depth - 1), () => char("a"));

for (const depth of [4, 8, 16]) {
  bind.count = 0;
  let state = nest(depth);
  for (let i = 0; i <= depth; i += 1) state = next(state, "a");
  console.log(`depth ${depth}: ${bind.count} calls`);
}
```

```text
depth 4: 10 calls
depth 8: 36 calls
depth 16: 136 calls
```

Twice the depth, about four times the work. The next token has to pass through every `bind` that is still open, and each one is taken apart and built again. [Chapter 4](04-continuations.md) removes that, with the most important idea of the course.
