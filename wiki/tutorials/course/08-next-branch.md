# 8. What is the stack still for?

**You have:** an engine that is right, but overflows on long input. **You will build:** a version in which no function ever waits for another. **You will be able to:** spot a tail call, and explain what `morphism` does.

This chapter doesn't fix the overflow. It does the half of the work that chapter 9 needs. We will show you what the change looks like, and then you practise it.

## From memory

1. Why does `alt` in chapter 7b run its last parser first?
2. What does `concat` do?
3. What happens to an early value while the rule is still being explored?

<details>
<summary>Answers</summary>

1. Everybody adds to the _front_ of a linked list. So what should be in front must be added last.
2. It gives one value to every continuation in a list.
3. It is put on a shelf, and given out when the sheet is final.

</details>

## Break it

At the end of chapter 7b, `r → b | a r` overflowed on 20,000 letters. How about a left-recursive grammar for the same strings?

<!-- run -->

```js
import * as library from "./07b-errors.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, parse, pure } = complete(library);
const input = "a".repeat(20_000) + "b";

const { right } = fix({
  right: ({ right }) =>
    alt(
      char("b"),
      map((_, n) => n + 1, char("a"), right)
    )
});
const { as } = fix({
  as: ({ as }) =>
    alt(
      pure(1),
      map((n) => n + 1, as, char("a"))
    )
});
const left = map((n) => n, as, char("b"));

for (const parser of [right, left])
  try {
    console.log(parse(parser, input));
  } catch (error) {
    console.log(String(error));
  }
```

**Predict** which of the two overflows.

<details>
<summary>What it prints</summary>

```text
RangeError: Maximum call stack size exceeded
[ 20001 ]
```

Only the right-recursive one.

</details>

In `r → a r`, each `r` is part of the one before it. There is a new sheet at every position, and on it is one card: "when you have an `r`, then the `r` before it is complete too". When the `b` comes, the news runs back through 20,000 sheets, one card calling the next.

That chain is as long as the input, and there is nothing wrong with it. The problem is that every link is a JavaScript call that is **still waiting for something**. For what? Look at `concat` again:

<!-- from: code/07b-errors.mjs -->

```js
oldestFirst(continuations).reduce(
  (later, continuation) => continuation(value, later),
  state
);
```

`reduce` calls a continuation, _waits for the tray to come back_, and then calls the next one. The same in `alt`. We said that we got rid of returning, but we did so only for _values_. The tray still comes back.

## The idea: pass on what comes after

Do the same trick a second time. In chapter 4 we asked "who gets the value?", and passed the answer along as a function. Now ask **"who gets the tray, when this branch is done?"**, and pass that along too.

> **The note.** Besides the card, everybody now gets a **note**. It says who gets the tray next. When you are done, don't bring the tray back. Do what the note says.

The note is a [next-branch continuation](../../reference/glossary.md#next-branch-continuation). The library's name for it is `morphism`. Read it as "the function that says what to do next with the state". (The first parameter of `map` is called `morphism` too. The two have nothing to do with each other. The word means only "function".) The types are now:

```
Parser       = (continuation, state, morphism) → answer
Continuation = (value, state, morphism) → answer
Morphism     = (state) → answer
```

What is "answer"? Whatever the very last note returns. No parser ever looks at it.

A call that is the last thing a function does is called a [tail call](../../reference/glossary.md#tail-call). In `return f(x)`, the call to `f` is a tail call. In `return 1 + f(x)` it is not, because the addition comes after it. **In this chapter, every call that passes the tray becomes a tail call.** (A call like `arrow(value)` doesn't pass the tray. It only makes a parser, and returns at once.)

## Build it

The finished version is [`08-next-branch.mjs`](code/08-next-branch.mjs). The functions with one thing to do hand the note on:

<!-- from: code/08-next-branch.mjs -->

```js
export const pure = (value) => (continuation, state, morphism) =>
  continuation(value, state, morphism);

const compose = (arrow, continuation) => (value, state, morphism) =>
  arrow(value)(continuation, state, morphism);

export const bind = (parser, arrow) => (continuation, state, morphism) =>
  parser(compose(arrow, continuation), state, morphism);
```

`fail` and `read` used to _return_ the new tray. Now they give it to `morphism`:

<!-- from: code/08-next-branch.mjs -->

```js
export const fail =
  (error) =>
  (_continuation, { result, continuations }, morphism) =>
    morphism({
      result: result.success
        ? result
        : { success: false, errors: { head: error, tail: result.errors } },
      continuations
    });

export const read =
  (arrow) =>
  (continuation, { result, continuations }, morphism) =>
    morphism({
      result,
      continuations: {
        head: compose(arrow, continuation),
        tail: continuations
      }
    });
```

Notice `read`. It has nothing more to do at this position, but the other branches have. That is what the note is for.

### `alt`: a chain of notes

`alt` has several parsers and one note. The first one to run must not go straight to `morphism`, because the others would never have their turn. So we write new notes:

<!-- from: code/08-next-branch.mjs -->

```js
export const alt =
  (...parsers) =>
  (continuation, state, morphism) => {
    let rest = morphism;
    for (const parser of parsers) {
      const after = rest;
      rest = (later) => parser(continuation, later, after);
    }
    return rest(state);
  };
```

`rest` is a note. In every round of the loop we wrap it: "run this parser, and after it do what the old note said".

`const after = rest` is needed. `rest` is one variable, and it changes in the next round. A function captures the _variable_, and not the value it had. So each note gets a constant of its own.

**Trace it.** What is `rest` after each round, for `alt(p, q)` with the note `m`?

| Round  | `rest`                          |
| ------ | ------------------------------- |
| before | `m`                             |
| 1, `p` | run `p`, then `m`               |
| 2, `q` | run `q`, then run `p`, then `m` |

Then the loop is over, and `rest(state)` starts the chain. So `q`, the last parser, runs first. That is the order that chapter 7b asked for, and we get it for nothing.

**Your turn.** The engine starts with `alt(p, alt(q, r))` and the note `m`. In which order do the parsers run?

<details>
<summary>Answer</summary>

The outer `alt` makes the note "run `alt(q, r)`, then run `p`, then `m`". The inner `alt` therefore gets the note "run `p`, then `m`", and wraps it: "run `r`, then run `q`, then run `p`, then `m`". So: `r`, `q`, `p`.

<!-- run -->

```js
import { alt, begin, bind, fail, pure } from "./08-next-branch.mjs";

const say = (name) =>
  bind(pure(null), () => {
    console.log(name);
    return fail(name);
  });

begin(alt(say("p"), alt(say("q"), say("r"))));
```

```text
r
q
p
```

</details>

### `concat`: the same chain

`alt` gives one card to many parsers. `concat` gives one value to many cards. The code has the same form:

<!-- from: code/08-next-branch.mjs -->

```js
const concat = (continuations) => (value, state, morphism) => {
  let rest = morphism;
  for (let list = continuations; list !== null; list = list.tail) {
    const after = rest;
    const { head } = list;
    rest = (later) => head(value, later, after);
  }
  return rest(state);
};
```

### `fix`: what comes after the exploration

Here is the interesting case. In chapter 7b, `fix` did this:

1. sign the sheet;
2. explore the rules, and **wait until that is over**;
3. tie the knot: the sheet is final, clear the desk, and give out the early values.

Step 3 comes _after_ the exploration. So what is it now? It is a note:

<!-- from: code/08-next-branch.mjs -->

```js
const own = states[key];
const { continuations } = own;
own.continuations = { head: continuation, tail: continuations };
if (continuations !== null) return morphism(state);
const rec = { done: false, value: null };
const tie = (later) => {
  const early = rec.value;
  rec.done = true;
  rec.value = concat(own.continuations);
  own.continuations = null;
  let rest = morphism;
  for (let list = early; list !== null; list = list.tail) {
    const after = rest;
    const { head } = list;
    rest = (last) => rec.value(head, last, after);
  }
  return rest(later);
};
return combinators[key](parsers)(
  (value, later, after) => {
    if (rec.done) return rec.value(value, later, after);
    rec.value = { head: value, tail: rec.value };
    return after(later);
  },
  state,
  tie
);
```

Take it in three pieces.

**Sign first, then ask.** We put our card on the sheet in any case. Then we look at what was there _before_ us, `continuations`. If there was a sheet, a search is going on, and we leave: `morphism(state)`. If there was none, we have just started one.

**Explore.** The rules get three things. The first is the special card. The second is the tray. The third is the note `tie`: "when every branch has been explored, do this."

**`rec`.** This small object is the shelf and the switch from chapter 6. While `done` is false, `value` is the list of early values, the shelf. When `done` is true, `value` is the function that delivers to the final sheet. One field with two uses, one after the other. That saves an object, and costs some clarity.

`tie` takes the early values off the shelf, flips the switch, clears the desk, and builds a chain of notes that delivers the values one by one. At the end of that chain stands the `morphism` that `fix` was given at the start.

### The start and the end

The first call needs a note as well. When everything is done, return the tray:

<!-- from: code/08-next-branch.mjs -->

```js
const identity = (state) => state;

export const begin = (parser) => parser(cons, empty, identity);

export const next = (continuations, value) =>
  concat(continuations)(value, empty, identity);
```

Look at `next`. Calling out a token is the same as delivering a value to a sheet. The reads that wait are a list of continuations, and the token is the value.

## Run it

Now nobody waits for the tray. **Predict:** does `r → b | a r` work with 20,000 letters? And here is a second question: `alt` with 100,000 parsers worked in chapter 7b. Does it still work?

<!-- run -->

```js
import * as before from "./07b-errors.mjs";
import * as after from "./08-next-branch.mjs";
import { complete } from "./helpers.mjs";

const attempt = (run) => {
  try {
    return run();
  } catch (error) {
    return String(error);
  }
};

for (const library of [before, after]) {
  const { alt, begin, char, fix, map, parse, pure } = complete(library);
  const { r } = fix({
    r: ({ r }) =>
      alt(
        char("b"),
        map((_, n) => n + 1, char("a"), r)
      )
  });
  const wide = alt(...Array.from({ length: 100_000 }, () => pure(1)));
  console.log(attempt(() => parse(r, "a".repeat(20_000) + "b")));
  console.log(attempt(() => begin(wide).result.success));
}
```

<details>
<summary>What it prints</summary>

```text
RangeError: Maximum call stack size exceeded
true
RangeError: Maximum call stack size exceeded
RangeError: Maximum call stack size exceeded
```

The first two lines are chapter 7b, and the last two are this chapter. We repaired nothing, and broke something that had worked.

</details>

Why? A function that makes a tail call has nothing left to do. Its place on the stack _could_ be given to the function it calls. Some languages promise to do that. Even the JavaScript standard has asked for it since 2015, but Node doesn't do it. So every call stays on the stack until the very end, although nobody is waiting for it. We used to come back from time to time, which freed the stack. Now we never come back.

So was it all for nothing? No. Think about what is on the stack now: only calls with **nothing left to do**. We could throw them all away. We need a way to tell JavaScript so.

## Exercises

**Warm-up.** Which of these calls to `f` are tail calls?

<!-- sketch -->

```js
const a = (x) => f(x);
const b = (x) => f(x) + 1;
const c = (x) => (x > 0 ? f(x) : 0);
const d = (x) => {
  const y = f(x);
  return y;
};
const e = (x) => g(f(x));
```

<details>
<summary>Solution</summary>

`a` and `c`. In `b` there is an addition after it, and in `e` a call to `g`. `d` is on the edge. It does nothing useful with the value, but as written, the function still has to receive it and return it. So it isn't one.

(This block is the only one in the chapter that you can't run.)

</details>

**Core.** In chapter 4 you wrote `both(x, y)`, a parser with two results: `continuation(y, continuation(x, state))`. Write it for this chapter. Every call must be a tail call.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import * as library from "./08-next-branch.mjs";
import { watch } from "./helpers.mjs";

const both = (x, y) => (continuation, state, morphism) =>
  continuation(y, state, (later) => continuation(x, later, morphism));

watch(library, both(1, 2), "");
```

```text
start     results [1,2], reads waiting 0
```

`y` goes first, because results are added to the front. The note says: "then the same with `x`, and then what I was told to do".

</details>

**Stretch.** What happens if a parser throws its note away, and returns the state? Predict how many reads wait here: `alt(char("a"), stop, char("b"))`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import * as library from "./08-next-branch.mjs";
import { complete, watch } from "./helpers.mjs";

const { alt, char } = complete(library);
const stop = (_continuation, state, _morphism) => state;

watch(library, alt(char("a"), stop, char("b")), "a");
```

```text
start     results [], reads waiting 1
after a   results [], errors ["b"], reads waiting 0
```

One, for `b`. It ran first. Then came `stop`, and it never passed the tray on, so `a` had no turn. Whoever holds the note decides the future of all the other branches. The library never does this: the note is always followed, whether a branch found something, failed, or waits.

</details>

## A trap

"`morphism` is what to do when a parser _fails_." In some other libraries there is a second continuation with that meaning, for backtracking. Ours is always followed. It doesn't mean "otherwise". It means "and then the others".

## Explain it

In two sentences: a function has a card and a note. Which one gets the value, and which one gets the tray?

## What breaks next

Two things bother us. The stack still overflows. And look at what the parser is waiting for:

<!-- run -->

```js
import * as library from "./08-next-branch.mjs";
import { complete } from "./helpers.mjs";

const { begin, char } = complete(library);

console.log(begin(char("a")).continuations);
```

```text
{ head: [Function (anonymous)], tail: null }
```

The whole state of the parse is in that function, and we can't see it. [Chapter 9](09-defunctionalization.md) solves both problems with one stroke, and ends with the real source code of the library.

## Go deeper

- [Continuations and defunctionalization](../../explanation/continuations-and-defunctionalization.md), sections 1 and 5.
- `card` and `note` are the two continuations of LogicT (2005), with the difference explained in the trap above. See the [bibliography](../../research/bibliography.md#kiselyov-shan-friedman-and-sabry-2005-logict).
