# 7b. What went wrong?

**You have:** an engine that finds every parse, and is silent when there is none. **You will build:** errors, and faster lists. **You will be able to:** say which token spoiled a parse, and why the engine works on the last alternative first.

This is an interlude. Nothing here changes how parsing works. But the library's state has this shape, so we need it before we go on. (That is why it has no number of its own.)

## From memory

1. What are the three values that `states[key]` can have in chapter 7?
2. When does the driver get a fresh tray?
3. In `alt`, who receives the tray after the first parser is done with it?

<details>
<summary>Answers</summary>

1. `null`: never entered in this scope. A desk without a sheet: entered before, no search now. A desk with a sheet: a search is going on.
2. For every token. `next` starts with `empty`.
3. The second parser.

</details>

## Break it

At the end of chapter 7, a parser for `ab` was given `ax`, and answered `[]`. Think about what we would like to know. There are really two questions: _where_ did it go wrong, and _what_ was expected there?

The first one has a surprisingly simple answer. All threads move together, one token at a time. When the last thread leaves, we are at the token that nobody could use.

So the parser needs to remember only what went wrong **at the current position**. Errors from earlier positions belong to threads that left while others went on. Nobody needs them any more.

## The idea: the tray holds results or reasons

`fail` gets an argument: the reason. It puts the reason on the tray. And the results become _one of two things_:

```
result = { success: true,  values }     somebody found something here
result = { success: false, errors }     nobody did. These are the reasons
```

A single success wipes out the errors of this position. If one thread found a sentence, it doesn't matter that another thread was disappointed.

## The other change: linked lists

Until now, everybody copied the tray in order to add something: `[...state.values, value]`. That is slow when there is a lot on it. Try this, first with chapter 7, and then with `07b-errors.mjs`:

<!-- varies -->

```js
import { alt, begin, pure } from "./07-scopes.mjs";

for (const size of [5000, 10_000, 20_000]) {
  const start = Date.now();
  begin(alt(...Array.from({ length: size }, () => pure(1))));
  console.log(`${size} results, ${Date.now() - start} ms`);
}
```

On our machine, chapter 7 took 1,492 ms for 20,000 results, and chapter 7b took 2 ms (one run). Every new result copies all the earlier ones.

A [linked list](../../reference/glossary.md#linked-list) is made of pairs, `{ head, tail }`. The `tail` is the rest of the list, or `null` at the end. To add something, make _one_ new pair in front:

<!-- run -->

```js
const one = { head: "a", tail: null };
const two = { head: "b", tail: one };

console.log(two);
console.log(one);
```

```text
{ head: 'b', tail: { head: 'a', tail: null } }
{ head: 'a', tail: null }
```

The old list is not copied, and not changed. That matters: we keep our promise that old states stay usable.

There is one price. What you add last comes first, so **the order is reversed**. Keep that in mind for `alt`.

## Build it

The finished version is [`07b-errors.mjs`](code/07b-errors.mjs). `fail` and `read` both add something to the front of a list:

<!-- from: code/07b-errors.mjs -->

```js
export const fail =
  (error) =>
  (_continuation, { result, continuations }) => ({
    result: result.success
      ? result
      : { success: false, errors: { head: error, tail: result.errors } },
    continuations
  });

export const read =
  (arrow) =>
  (continuation, { result, continuations }) => ({
    result,
    continuations: {
      head: compose(arrow, continuation),
      tail: continuations
    }
  });
```

The state's two parts are now called `result` and `continuations`, as in the library. What we called `reads` is a list of continuations: each is waiting for one value, a token.

`compose` is new as a name, but not as a thing. It is the card that `bind` writes: "give the value to `arrow`, and give what comes out my continuation". It turns out that `read` was writing the same card. A token is a value like any other:

<!-- from: code/07b-errors.mjs -->

```js
const compose = (arrow, continuation) => (value, state) =>
  arrow(value)(continuation, state);

export const bind = (parser, arrow) => (continuation, state) =>
  parser(compose(arrow, continuation), state);
```

`alt` now runs its **last** parser first. Everybody adds to the front. So whoever should be in front at the end must come last:

<!-- from: code/07b-errors.mjs -->

```js
export const alt =
  (...parsers) =>
  (continuation, state) =>
    parsers.reduceRight((later, parser) => parser(continuation, later), state);
```

And the outermost card puts a result on the tray, and drops the errors:

<!-- from: code/07b-errors.mjs -->

```js
const cons = (value, { result, continuations }) => ({
  result: {
    success: true,
    values: { head: value, tail: result.success ? result.values : null }
  },
  continuations
});
```

([`cons`](../../reference/glossary.md#cons) is the traditional name for "add to the front of a linked list". It comes from Lisp.)

Handing one value to a whole sheet has its own function now, `concat`. A sheet is a linked list too, so its last card is the oldest one:

<!-- from: code/07b-errors.mjs -->

```js
const concat = (continuations) => (value, state) =>
  oldestFirst(continuations).reduce(
    (later, continuation) => continuation(value, later),
    state
  );
```

`fix` is the one of chapter 7, with these lists and names. Read it once in the file. One object, `rec`, now does the work of both `early` and `done`. The next chapter takes it apart.

## Trace it

The table has a new column. The parser is `a | b`, and the input is `c`. From now on, `char` calls `fail(expected)`, so that an error is the character that was wanted.

| Position | Token | Results | Errors here | Reads waiting |
| -------- | ----- | ------- | ----------- | ------------- |
| 0        |       | none    | none        | `a`, `b`      |
| 1        | `c`   | none    | `a`, `b`    | none          |

**Your turn.** The parser is `ab | cd`, and the input is `cx`. Which errors are reported at the end? Is `a` among them?

<details>
<summary>Answer</summary>

| Position | Token | Results | Errors here | Reads waiting |
| -------- | ----- | ------- | ----------- | ------------- |
| 0        |       | none    | none        | `a`, `c`      |
| 1        | `c`   | none    | `a`         | `d`           |
| 2        | `x`   | none    | `d`         | none          |

`a` was an error at position 1. But then the tray was changed, and the other thread went on. Only `d` is left, and that is the right message: after `c` we wanted a `d`.

From chapter 7b to chapter 10 our files export only what the library has. `complete` adds `char` and `parse` again:

<!-- run -->

```js
import * as library from "./07b-errors.mjs";
import { complete, watch } from "./helpers.mjs";

const engine = complete(library);
const { alt, char, map } = engine;
const word = (x, y) => map((p, q) => p + q, char(x), char(y));

watch(engine, alt(word("a", "b"), word("c", "d")), "cx");
```

```text
start     results [], reads waiting 2
after c   results [], errors ["a"], reads waiting 1
after x   results [], errors ["d"], reads waiting 0
```

</details>

## Exercises

**Warm-up.** What is the result of `alt(fail("no"), pure(1))`? And of `alt(pure(1), fail("no"))`? Predict both.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { alt, begin, fail, pure } from "./07b-errors.mjs";

console.log(begin(alt(fail("no"), pure(1))).result);
console.log(begin(alt(pure(1), fail("no"))).result);
```

```text
{ success: true, values: { head: 1, tail: null } }
{ success: true, values: { head: 1, tail: null } }
```

The same. `cons` drops the errors that came before, and `fail` adds none after a success.

</details>

**Core.** Report the _position_ of an error, without changing the engine. Hint: who decides what a token is?

<details>
<summary>Solution</summary>

The driver does. A token can be any value, for example a pair of a character and its index.

<!-- run -->

```js
import { begin, fail, map, next, pure, read } from "./07b-errors.mjs";

const char = (expected) =>
  read(({ text, index }) =>
    text === expected
      ? pure(text)
      : fail(`expected ${expected} but found ${text} at ${index}`)
  );

let state = begin(map((x, y) => x + y, char("a"), char("b")));
for (const [index, text] of [..."ax"].entries())
  state = next(state.continuations, { text, index });
console.log(state.result.errors.head);
```

```text
expected b but found x at 1
```

</details>

**Stretch.** The input ends too early: only `a`, for the parser `ab`. What are `result` and `continuations` then? How can a driver tell "wrong token" from "not finished yet"?

<details>
<summary>Solution</summary>

`result` is `{ success: false, errors: null }`: no success, and nobody has complained. `continuations` is not `null`: somebody is still waiting. After a wrong token it is the other way round: there are errors, and nobody waits. Chapter 12 uses this.

</details>

**From chapter 5.** Close the page, and explain to an imaginary colleague why `list → 1 | list , 1` doesn't run for ever. Use the words _desk_, _sheet_ and _card_. Then again without them.

## A trap

"`fail` stops the parse." It ends one thread. The others don't even notice.

## Explain it

In two sentences: why are the errors at the end always about the furthest token that was reached?

## What breaks next

We have been careful about the time. We haven't looked at the stack. This right-recursive grammar is `r → b | a r`. It is fine in every way that we know. Give it 20,000 letters:

<!-- run -->

```js
import * as library from "./07b-errors.mjs";
import { complete } from "./helpers.mjs";

const { alt, char, fix, map, parse } = complete(library);
const { r } = fix({
  r: ({ r }) =>
    alt(
      char("b"),
      map((_, count) => count + 1, char("a"), r)
    )
});

try {
  parse(r, "a".repeat(20_000) + "b");
} catch (error) {
  console.log(String(error));
}
```

```text
RangeError: Maximum call stack size exceeded
```

[Chapter 8](08-next-branch.md) looks for the reason, and makes things worse before they get better.
