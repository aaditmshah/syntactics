# 4. Who gets the value?

**You have:** a parser that can be paused after every token, but does too much work. **You will build:** the same parser, told in advance what to do with its values. **You will be able to:** read and write functions in continuation-passing style.

This is the most important idea of the course. Take your time. Everything after it is a use of it.

## From memory

1. What are the two parts of a process in chapter 3?
2. `bind(process, arrow)` treats values and reads differently. How?
3. Why does the left-recursive list overflow in chapter 2?

<details>
<summary>Answers</summary>

1. The values found here, and the functions that wait for a token.
2. What was found continues now. What is waiting continues later: `bind` leaves a new reader that will `bind` again.
3. `left` enters `left` before a token has been read, so the second call is in the same situation as the first.

</details>

## Break it

With chapter 3's engine, `bind`s nested to the left gave 10, 36 and 136 calls for depths 4, 8 and 16.

**Predict** the number for depth 32. Try to find the pattern first.

<!-- run -->

```js
import { bind, char, next } from "./03-one-token-at-a-time.mjs";

const nest = (depth) =>
  depth === 0 ? char("a") : bind(nest(depth - 1), () => char("a"));

bind.count = 0;
let state = nest(32);
for (let i = 0; i <= 32; i += 1) state = next(state, "a");
console.log(bind.count);
```

<details>
<summary>What it prints</summary>

```text
528
```

32 + 31 + 30 + … + 1. For the first token, all 32 `bind`s are open, and each one is rebuilt. For the second token 31 are open, and so on.

</details>

Think of it as post. A worker finds a value, and gives it to the boss, a `bind`. That boss gives it to the next boss, another `bind`, and so on up to the top. Then the instructions come all the way down again. This happens for every token.

What if the worker knew from the start where the value must go?

## The idea: say what happens next, before it happens

Here are two ordinary functions, and a program that uses them:

<!-- run -->

```js
const add = (x, y) => x + y;
const double = (x) => 2 * x;

console.log(double(add(3, 4)));
```

```text
14
```

`add` returns 7 to whoever called it, and the caller knows what to do next: double it. Now we write the same program so that nobody returns anything useful. Each function gets one more argument, a function that says what to do with the value:

<!-- run -->

```js
const add = (x, y, k) => k(x + y);
const double = (x, k) => k(2 * x);

add(3, 4, (sum) => double(sum, (result) => console.log(result)));
```

```text
14
```

The usual short name for such an argument is `k`. It is called a [continuation](../../reference/glossary.md#continuation): it is how the program _continues_. Writing functions like this is called [continuation-passing style](../../reference/glossary.md#continuation-passing-style).

Read `(sum) => double(sum, …)` aloud: "_when you have the sum_, double it, and then…".

In our picture:

> **The card.** Every worker in the office now carries a **card**. It says what to do with a value, once there is one. Nobody reports to a boss any more. They read their card.

You have seen continuations before, under the name "callback". One difference matters: a callback often runs _later_. Most of our continuations run at once. Only a `read` keeps its card until later.

Before, we said that a waiting worker could be continued twice, which people cannot do. A card makes it plausible: you can copy a card.

## Build it, step 1: parsers that take a card

A parser is now a function that takes a continuation. What it returns is still a process, as in chapter 3.

<!-- run -->

```js
const pure = (value) => (continuation) => continuation(value);
const fail = () => (_continuation) => ({ values: [], reads: [] });
const read = (accept) => (continuation) => ({
  values: [],
  reads: [(token) => accept(token)(continuation)]
});
const bind = (parser, arrow) => (continuation) =>
  parser((value) => arrow(value)(continuation));

const char = (expected) =>
  read((received) => (received === expected ? pure(received) : fail()));
const ab = bind(char("a"), (x) => bind(char("b"), (y) => pure(x + y)));

const found = (value) => ({ values: [value], reads: [] });
let state = ab(found);
console.log(state);
state = state.reads[0]("a");
state = state.reads[0]("b");
console.log(state);
```

```text
{ values: [], reads: [ [Function (anonymous)] ] }
{ values: [ 'ab' ], reads: [] }
```

Go through the four functions slowly:

- `pure(value)` has a value, so it does what the card says.
- `fail()` has none. It throws the card away.
- `read(accept)` cannot do anything yet. It leaves a function behind that remembers the card. When the token comes, `accept` says which parser to use, and _that_ parser gets the card.
- `bind(parser, arrow)` is the star. It runs `parser`, with a new card: "when you have a value, ask `arrow` for the next parser, and give it my own card."

If the order of the calls makes your head spin, replace each call by its body, on paper. Call the outermost card C0, and let `f` and `g` be the two arrows in `ab`:

```
ab(C0)
  is  bind(char("a"), f)(C0)
  is  char("a")(C1)                 where C1 = (value) => f(value)(C0)
  is  a process with one read, which holds C1.   Stop. We need a token.

the token "a" comes
  so  pure("a")(C1)
  is  C1("a")
  is  f("a")(C0)                    now x is "a"
  is  bind(char("b"), g)(C0)
  is  char("b")(C2)                 where C2 = (value) => g(value)(C0)
  is  a process with one read, which holds C2.   Stop again.

the token "b" comes
  so  pure("b")(C2)
  is  C2("b")
  is  g("b")(C0)                    now y is "b"
  is  pure("ab")(C0)
  is  C0("ab")                      a result
```

Do this once with your own pen. It is worth more than reading the page twice.

Compare this `bind` with the one of chapter 3. It doesn't look at values or reads. It doesn't rebuild anything. It writes one card, and it is out of the way for ever.

## Build it, step 2: one tray for everybody

We still need `alt`. In chapter 3 it made one process from several, copying their lists. We would do that again and again, on every level.

Here is a cheaper way. Pass one collection from hand to hand. Everybody adds what they have, and passes it on:

> **The tray.** At every position there is one **tray**. It goes round the office. A worker who has found a result puts it on the tray. A worker who waits for a token puts the card on it. When it has been everywhere, the driver takes it.

We call the tray the [state](../../reference/glossary.md#state). Every parser receives it, and returns it with something added. So do continuations:

```
State        = { values, reads }
Continuation = (value, state) → state
Parser       = (continuation, state) → state
```

Two things move now, in opposite directions. The **value** goes _forward_, to the card. The **tray** comes _back_, with `return`, so that it can be handed to the next one. When you read a line of this engine, ask which of the two it is about.

Now the real engine, [`04-continuations.mjs`](code/04-continuations.mjs). It is step 1 with a tray:

<!-- from: code/04-continuations.mjs -->

```js
export const empty = { values: [], reads: [] };

export const pure = (value) => (continuation, state) =>
  continuation(value, state);

export const fail = () => (_continuation, state) => state;

export const read = (accept) => (continuation, state) => ({
  ...state,
  reads: [...state.reads, (token, later) => accept(token)(continuation, later)]
});
```

`fail` adds nothing, and passes the tray on. `read` adds a function to the waiting ones. That function will receive a token, and also a _new_ tray, `later`, because by then we will be at the next position.

<!-- from: code/04-continuations.mjs -->

```js
export const bind = (parser, arrow) => (continuation, state) =>
  parser((value, later) => arrow(value)(continuation, later), state);

export const alt =
  (...parsers) =>
  (continuation, state) =>
    parsers.reduce((later, parser) => parser(continuation, later), state);
```

`alt` passes the tray through all of its parsers, one after the other. They all get the **same card**. Whoever finds a value, it goes to the same place.

`map` and `char` are the same as in chapter 1, letter by letter. They never knew how parsers work.

The driver has two parts. `begin` runs everything that can happen before the first token. `next` calls out a token:

<!-- from: code/04-continuations.mjs -->

```js
export const begin = (parser) =>
  parser(
    (value, state) => ({ ...state, values: [...state.values, value] }),
    empty
  );

export const next = (reads, token) =>
  reads.reduce((state, resume) => resume(token, state), empty);
```

In `begin` you see the outermost card. It says: "a value that comes here is a result, so put it on the tray."

Both start with `empty`, a fresh tray. That is why results from an earlier position don't stay around.

## Trace it

Let us follow `ab` from step 1 on the input `ab`. Give every card a name, and write down what it says.

| Position | Token | Results | Reads waiting | The card it holds                               |
| -------- | ----- | ------- | ------------- | ----------------------------------------------- |
| 0        |       | none    | one, for `a`  | C1: call the value `x`, then read `b` with C2   |
| 1        | `a`   | none    | one, for `b`  | C2: call the value `y`, then give `x + y` to C0 |
| 2        | `b`   | `ab`    | none          | –                                               |

C0 is the outermost card, the one from `begin`. Each card mentions the next one. The whole future of the parse is in this chain: C1, then C2, then C0.

**Your turn.** The parser is `bind(alt(char("a"), pure("-")), (x) => bind(char("b"), (y) => pure(x + y)))`, and the input is `b`. How many reads wait at position 0? What is on their cards?

<details>
<summary>Answer</summary>

Two. `alt` gives C1 to both of its parsers. The first waits for `a`, holding C1. The second is `pure("-")`, which has a value at once, so it follows C1: `x` is `-`, and now a read waits for `b`, holding C2.

Here it is as calls, as in step 1, but with the tray. T0 is the empty tray, and `f` is the outer arrow:

```
bind(alt(char("a"), pure("-")), f)(C0, T0)
  is  alt(char("a"), pure("-"))(C1, T0)   where C1 = (value, tray) => f(value)(C0, tray)
  is  pure("-")(C1, T1)                   where T1 = char("a")(C1, T0), a tray with one read
  is  C1("-", T1)
  is  f("-")(C0, T1)                      now x is "-"
  is  char("b")(C2, T1)
  is  T2, a tray with two reads
```

C1 went to both parsers. The tray went through one after the other.

| Position | Token | Results | Reads waiting               |
| -------- | ----- | ------- | --------------------------- |
| 0        |       | none    | two: for `a` (C1), `b` (C2) |
| 1        | `b`   | `-b`    | none                        |

You can print such a table with the **stepper** from [`helpers.mjs`](code/helpers.mjs). It works with every engine from here on:

<!-- run -->

```js
import * as engine from "./04-continuations.mjs";
import { watch } from "./helpers.mjs";

const { alt, bind, char, pure } = engine;
const parser = bind(alt(char("a"), pure("-")), (x) =>
  bind(char("b"), (y) => pure(x + y))
);

watch(engine, parser, "b");
```

```text
start     results [], reads waiting 2
after b   results ["-b"], reads waiting 0
```

</details>

## Did it help?

Now `bind` does its work only once. We count by wrapping it:

<!-- run -->

```js
import { begin, bind, char, next } from "./04-continuations.mjs";

let calls = 0;
const counted = (parser, arrow) => (continuation, state) => {
  calls += 1;
  return bind(parser, arrow)(continuation, state);
};
const nest = (depth) =>
  depth === 0 ? char("a") : counted(nest(depth - 1), () => char("a"));

for (const depth of [4, 8, 16, 32]) {
  calls = 0;
  let state = begin(nest(depth));
  for (let i = 0; i <= depth; i += 1) state = next(state.reads, "a");
  console.log(`depth ${depth}: ${calls} calls, results ${state.values}`);
}
```

```text
depth 4: 4 calls, results a
depth 8: 8 calls, results a
depth 16: 16 calls, results a
depth 32: 32 calls, results a
```

Each `bind` runs one time, however many tokens follow.

## Exercises

**Warm-up.** Write `sum(numbers, k)` in continuation-passing style, where `numbers` is an array: no result is returned, it is given to `k`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
const sum = ([first, ...rest], k) =>
  first === undefined ? k(0) : sum(rest, (total) => k(first + total));

sum([1, 2, 3], (total) => console.log(total));
```

```text
6
```

Look at the continuation in the middle: "when you have the total of the rest, add `first`, and give that to `k`". It has the same form as the card that `bind` writes.

</details>

**Core.** A continuation is an ordinary function. So a parser may call it once, or not at all, or several times. Which of `pure`, `fail`, `read` and `alt` does what?

<details>
<summary>Solution</summary>

`pure`: exactly once, now. `fail`: never. `read`: not now. Later, it depends on what `accept` answers. `alt`: it passes the card on to every parser, so it can be used any number of times.

</details>

**Core.** Write `both(x, y)`, a parser that reads nothing and has two results. Don't use `alt`. Call the continuation yourself.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { parse } from "./04-continuations.mjs";

const both = (x, y) => (continuation, state) =>
  continuation(y, continuation(x, state));

console.log(parse(both(1, 2), ""));
```

```text
[ 1, 2 ]
```

The inner call returns the tray with `1` on it, and the outer call adds `2`. It does the same as `alt(pure(1), pure(2))`.

</details>

**Stretch.** From memory: what is the output of chapter 1's `map((x, y) => x + y, p, p)` on `aaa`, when `p` is `a` or `aa`? Now predict what the stepper prints for it, and check.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import * as engine from "./04-continuations.mjs";
import { watch } from "./helpers.mjs";

const { alt, char, map } = engine;
const p = alt(
  char("a"),
  map((x, y) => x + y, char("a"), char("a"))
);

watch(
  engine,
  map((x, y) => `${x} ${y}`, p, p),
  "aaa"
);
```

```text
start     results [], reads waiting 2
after a   results [], reads waiting 3
after a   results ["a a"], reads waiting 3
after a   results ["a aa","aa a"], reads waiting 1
```

After three tokens there are two results, as in chapter 1.

</details>

## A trap

"The continuation is what comes back." It is the other way round: it is what lies _ahead_. If you get lost in this style, don't ask "what does this return?" Ask "who gets the value?" (The tray does come back. But that is the same for everybody, so it is never the interesting question.)

## Explain it

In two sentences: why does the parser of this chapter not slow down when `bind`s are nested?

## What breaks next

We left `fix` behind in chapter 2. Bring it back. It is the same function, with the new arguments:

<!-- run -->

```js
import { alt, begin, char, map } from "./04-continuations.mjs";

const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = (continuation, state) =>
      combinators[key](parsers)(continuation, state);
  return parsers;
};

const { list } = fix({
  list: ({ list }) =>
    alt(
      char("1"),
      map((...v) => v.join(""), list, char(","), char("1"))
    )
});

try {
  begin(list);
} catch (error) {
  console.log(String(error));
}
```

```text
RangeError: Maximum call stack size exceeded
```

The old enemy is still here. But this time we have a new weapon: whoever asks for a list carries a **card**. In [chapter 5](05-left-recursion.md) that turns out to be enough.

## Go deeper

- [Continuations and defunctionalization](../../explanation/continuations-and-defunctionalization.md) shows the same change on a smaller example, and gives its name in mathematics.
- Claessen's "Parallel Parsing Processes" (2004) is the source of the breadth-first idea, and of this `bind`. The paper reaches it by calculation, from laws, where we reached it by counting. See the [bibliography](../../research/bibliography.md#claessen-2004).
