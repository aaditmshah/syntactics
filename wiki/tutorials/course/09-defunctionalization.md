# 9. Can a function be a piece of data?

**You have:** an engine in which every call is a tail call. **You will build:** version 1.0.1 of the library, line by line. **You will be able to:** read every line of it, and say which function of chapter 8 it came from.

This is the longest chapter. It contains **no new parsing idea**. Everything that this program does, chapter 8 does too. We only write it in another way. Take it in two or three sittings.

## From memory

1. What are the three arguments of a parser in chapter 8?
2. What makes a call a tail call?
3. `rec` has a field that is used for two things, one after the other. Which things?

<details>
<summary>Answers</summary>

1. The continuation (who gets the value), the state (the tray), and the morphism (who gets the tray afterwards).
2. Nothing is left to do after it.
3. At first `value` is the list of early values. After the knot is tied, it is what delivers a value to the final sheet.

</details>

## Break it

Chapter 8 left two problems: the stack overflows, and the waiting parser prints as `[Function (anonymous)]`. Here are both again, on something much smaller than a parser. `sum(4)` is 4 + 3 + 2 + 1. `sumK` is the same in continuation-passing style:

<!-- run -->

```js
import { sum, sumK } from "./09-sum.mjs";

const attempt = (run) => {
  try {
    return run();
  } catch (error) {
    return String(error);
  }
};

console.log(
  sum(4),
  sumK(4, (value) => value)
);
console.log(attempt(() => sumK(1_000_000, (value) => value)));
```

```text
10 10
RangeError: Maximum call stack size exceeded
```

## The idea: write down what the function would have remembered

Here is `sumK`:

<!-- from: code/09-sum.mjs -->

```js
export const sumK = (n, k) =>
  n === 0 ? k(0) : sumK(n - 1, (rest) => k(n + rest));
```

It creates a new function in every round. Question: how many _kinds_ of functions does it create? Look at the source. There is only one place where a function is written: `(rest) => k(n + rest)`. All of them have the same body. They differ only in what they **captured**: the `n` and the `k` of their round. A JavaScript function together with its captured variables is called a [closure](../../reference/glossary.md#closure).

So we don't need a function. We need a note of what was captured, and a name for the body:

```
(rest) => k(n + rest)      becomes      { case: "add", n, next: k }
```

Such an object is a [record](../../reference/glossary.md#record). And somebody has to know what `"add"` means. That is one ordinary function, `applyK`:

<!-- from: code/09-sum.mjs -->

```js
const applyK = (k, value) =>
  k.case === "done" ? value : applyK(k.next, k.n + value);

export const sumD = (n, k) =>
  n === 0 ? applyK(k, 0) : sumD(n - 1, { case: "add", n, next: k });
```

This has a long name: [defunctionalization](../../reference/glossary.md#defunctionalization). John Reynolds described it in 1972. The recipe is short:

1. Find every place where the program creates a function while it runs.
2. Give each place a name. Replace the function by a record: the name, and what was captured.
3. Write one function that looks at the name, and does what the body did.

> **The printed form.** In the office, cards and notes were handwritten until now. Any instruction could be on them, and only the one who wrote it knew how it worked. Now we use **printed forms**. There are 14 kinds. Each has a title and a few blanks to fill in. One clerk knows what to do with each kind. And anyone can read a form.

### Then a loop

`sumD` overflows as well, since it still calls. But every call is a tail call, and now we know every function that can be called. There are only _two_, `sumD` and `applyK`. A tail call to a function that we know is nothing but: **give the variables new values, and start again**. That is a loop.

<!-- from: code/09-sum.mjs -->

```js
export const sumLoop = (start) => {
  let n = start;
  let k = { case: "done" };
  while (n > 0) {
    k = { case: "add", n, next: k };
    n -= 1;
  }
  let value = 0;
  while (k.case !== "done") {
    value = k.n + value;
    k = k.next;
  }
  return value;
};
```

<!-- run -->

```js
import { sumLoop } from "./09-sum.mjs";

console.log(sumLoop(4), sumLoop(1_000_000));
```

```text
10 500000500000
```

The work that was waiting on the stack is now in a chain of objects, `k`. There is far more room for objects than for calls. A loop that makes the calls on behalf of a program is called a [trampoline](../../reference/glossary.md#trampoline).

Make sure that you are comfortable with these four versions of `sum`. The rest of the chapter does the same to the engine.

## Step 1: find the functions

Open [`08-next-branch.mjs`](code/08-next-branch.mjs) in one window, and [the engine of v1.0.1](../../research/probes/engine-v1.0.1.mjs) in another. (Our `09-defunctionalized.mjs` only passes that file on.) Go through chapter 8 and mark every place where a function is created at run time.

**Predict** how many you will find, before you look at this table.

<details>
<summary>The complete list</summary>

| Created in chapter 8 by       | The function                                   | Record in v1.0.1 | What it captured                          |
| ----------------------------- | ---------------------------------------------- | ---------------- | ----------------------------------------- |
| `pure(value)`                 | the parser                                     | `pure`           | `value`                                   |
| `bind(parser, arrow)`         | the parser                                     | `bind`           | `parser`, `arrow`                         |
| `alt(...parsers)`             | the parser                                     | `alt`            | `parsers`                                 |
| `fail(error)`                 | the parser                                     | `fail`           | `error`                                   |
| `read(arrow)`                 | the parser                                     | `read`           | `arrow`                                   |
| `fix`                         | `parsers[key]`                                 | `fix`            | `key`, `combinators`, `states`, `parsers` |
| `compose(arrow, …)`           | the card written by `bind` and `read`          | `compose`        | `arrow`, `continuation`                   |
| `concat(continuations)`       | the card "give it to the whole sheet"          | `concat`         | `continuations`                           |
| `fix`, the special card       | `(value, later, after) => { if (rec.done) … }` | `rec`            | `done`, `value`                           |
| `cons`                        | the outermost card                             | `cons`           | nothing                                   |
| `alt`, in its loop            | the note `(later) => parser(…)`                | `run`            | `parser`, `continuation`, `morphism`      |
| `concat` and `tie`, in a loop | the note `(later) => head(value, …)`           | `resume`         | `continuation`, `value`, `morphism`       |
| `fix`, the note `tie`         | `(later) => { … }`                             | `tie`            | `key`, `states`, `rec`, `morphism`        |
| `identity`                    | the outermost note                             | `identity`       | nothing                                   |

Fourteen. (`cons` and `identity` are created only once, but they are passed around like the others, so they need a record too.)

Two rows differ a little from chapter 8. There, `tie` captured the desk itself, `own`. The record keeps `states` and `key`, which lead to the same desk. And the notes that `tie` writes captured `rec`. The record holds what is in `rec.value` by then: the card for the final sheet.

</details>

There are three kinds of functions in this table, and they take different arguments. Keep this in view while you read the loop:

| Kind             | It is called with                   | Records                                      |
| ---------------- | ----------------------------------- | -------------------------------------------- |
| **Parser**       | `{ continuation, state, morphism }` | `pure`, `bind`, `alt`, `fail`, `read`, `fix` |
| **Continuation** | `{ value, state, morphism }`        | `compose`, `concat`, `rec`, `cons`           |
| **Morphism**     | `{ state }`                         | `run`, `resume`, `tie`, `identity`           |

If a line of the engine ever confuses you, ask which of the three kinds it deals with.

## Step 2: write the records

The functions that the user calls now only fill in a form. Nothing is executed:

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const pure = (value) => ({ case: "pure", value });

const bind = (parser, arrow) => ({ case: "bind", parser, arrow });
```

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const alt = (...parsers) => ({ case: "alt", parsers });

const fail = (error) => ({ case: "fail", error });

const read = (arrow) => ({ case: "read", arrow });
```

We leave `map` and `fix` for later.

## Step 3: write the loop

There will be one function, `apply`, that knows all the forms. It has two variables:

- `closure`: the record of the function that is being called;
- `inputs`: an object with the arguments of the call.

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const apply = (application) => {
  let { closure, inputs } = application;

  while (closure.case !== "identity") {
    switch (closure.case) {
```

And here is the whole translation in one rule:

```
f(a, state, morphism)        becomes        closure = f;
                                            inputs = { value: a, state, morphism };
                                            continue;
```

A tail call turns into "set the two variables, and go round again". So every `case` does the same three things. It takes what it needs out of `closure`: that was captured. It takes what it needs out of `inputs`: those are the arguments. And it sets both variables for the next call.

Now we go through them, always chapter 8 first.

### `pure`

<!-- from: code/08-next-branch.mjs -->

```js
export const pure = (value) => (continuation, state, morphism) =>
  continuation(value, state, morphism);
```

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "pure": {
        const { value } = closure;
        const { continuation, state, morphism } = inputs;
        closure = continuation;
        inputs = { value, state, morphism };
        continue;
      }
```

The function called `continuation`. So `continuation` becomes the next `closure`. A continuation wants `{ value, state, morphism }`, and those are the `inputs`.

**Cover the next one, and try to write it yourself** before you look. You have everything that you need.

### `bind` and `compose`

<!-- from: code/08-next-branch.mjs -->

```js
const compose = (arrow, continuation) => (value, state, morphism) =>
  arrow(value)(continuation, state, morphism);

export const bind = (parser, arrow) => (continuation, state, morphism) =>
  parser(compose(arrow, continuation), state, morphism);
```

<details>
<summary>The two cases</summary>

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "bind": {
        const { parser, arrow } = closure;
        const { continuation, state, morphism } = inputs;
        closure = parser;
        inputs = {
          continuation: { case: "compose", arrow, continuation },
          state,
          morphism
        };
        continue;
      }
      case "compose": {
        const { arrow, continuation } = closure;
        const { value, state, morphism } = inputs;
        closure = arrow(value);
        inputs = { continuation, state, morphism };
        continue;
      }
```

`bind` calls the parser, with a new card. `compose` _is_ that card. When it is called with a value, it asks `arrow` for the next parser, and calls that.

`arrow(value)` is a real JavaScript call. It is _your_ function, and the engine can't turn it into a record. But it returns quickly, with another record. It doesn't stay on the stack.

</details>

### `alt` and `run`

<!-- from: code/08-next-branch.mjs -->

```js
let rest = morphism;
for (const parser of parsers) {
  const after = rest;
  rest = (later) => parser(continuation, later, after);
}
return rest(state);
```

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "alt": {
        const { parsers } = closure;
        const { continuation, state, morphism } = inputs;
        closure = morphism;
        for (const parser of parsers)
          closure = { case: "run", parser, continuation, morphism: closure };
        inputs = { state };
        continue;
      }
      case "run": {
        const { parser, continuation, morphism } = closure;
        const { state } = inputs;
        closure = parser;
        inputs = { continuation, state, morphism };
        continue;
      }
```

The variable `closure` plays the part of `rest`. The function `(later) => parser(continuation, later, after)` has become the record `run`. It captured three things, and they are its three fields.

We don't need `const after` any more. A record stores the _value_ of `closure`, and not the variable.

After the loop, `closure` is the first note of the chain. A note wants only `{ state }`.

### `fail` and `read`

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "fail": {
        const { error } = closure;
        const {
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result: result.success
              ? result
              : {
                  success: false,
                  errors: { head: error, tail: result.errors }
                },
            continuations
          }
        };
        continue;
      }
      case "read": {
        const { arrow } = closure;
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
              head: { case: "compose", arrow, continuation },
              tail: continuations
            }
          }
        };
        continue;
      }
```

Both ended with `morphism({ … })` in chapter 8. So both set `closure = morphism`, and `inputs` to the new tray.

`read` is where a thread stops. Its card goes on the tray as a `compose` record: arrow and continuation. This is the thing that used to print as `[Function (anonymous)]`.

### `cons` and `identity`

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "cons": {
        const {
          value,
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result: {
              success: true,
              values: {
                head: value,
                tail: result.success ? result.values : null
              }
            },
            continuations
          }
        };
        continue;
      }
```

There is no `case "identity"`. In chapter 8, `identity` returned the state. Here it ends the loop: look at the condition of the `while`. And after the loop:

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      // no default
    }
  }

  return inputs.state;
};
```

### `concat` and `resume`

<!-- from: code/08-next-branch.mjs -->

```js
let rest = morphism;
for (let list = continuations; list !== null; list = list.tail) {
  const after = rest;
  const { head } = list;
  rest = (later) => head(value, later, after);
}
return rest(state);
```

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "concat": {
        let { continuations } = closure;
        const { value, state, morphism } = inputs;
        closure = morphism;
        while (continuations !== null) {
          closure = {
            case: "resume",
            continuation: continuations.head,
            value,
            morphism: closure
          };
          continuations = continuations.tail;
        }
        inputs = { state };
        continue;
      }
      case "resume": {
        const { continuation, value, morphism } = closure;
        const { state } = inputs;
        closure = continuation;
        inputs = { value, state, morphism };
        continue;
      }
```

The same dance as `alt` and `run`. `alt` runs many parsers with one card, and `concat` resumes many cards with one value.

## Step 4: `fix`, `rec` and `tie`

These are the last three. They are longer, so go slowly. First the function that the user calls:

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const fix = (combinators) => {
  const states = {};
  const parsers = {};
  for (const key of Object.keys(combinators)) {
    states[key] = null;
    parsers[key] = { case: "fix", key, combinators, states, parsers };
  }
  return parsers;
};
```

It draws the floor plan of chapter 7: every entry of `states` is `null`. Each parser is a record that knows its own name (`key`), all the rules (`combinators`), its desks (`states`), and its colleagues (`parsers`). In chapter 8 it captured the same four things.

`parsers` contains records that contain `parsers`. That is a circle, and it is what makes the grammar recursive. An object can refer to itself once it exists.

### `case "fix"`, first half: which office?

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "fix": {
        const { key, combinators, states: fixStates } = closure;
        const { continuation, state, morphism } = inputs;
        if (fixStates[key] === null) {
          const states = {};
          const parsers = {};
          for (const name of Object.keys(fixStates)) {
            states[name] = fixStates[name];
            parsers[name] = {
              case: "fix",
              key: name,
              combinators,
              states,
              parsers
            };
          }
          states[key] = { continuations: null };
          closure = parsers[key];
        }
```

Compare it with chapter 8:

<!-- from: code/08-next-branch.mjs -->

```js
if (states[key] === null)
  return scope({ ...states, [key]: { continuations: null } })[key](
    continuation,
    state,
    morphism
  );
```

If this desk has never been used in this scope, make a new scope. The loop copies the entries, `states[name] = fixStates[name]`, and shares the desks behind them. It also makes a new set of parsers which belong to the new scope. Then this one desk becomes real, and `closure` is now the parser of the _new_ scope.

Chapter 8 now _calls_ that parser. The library saves itself a turn of the loop. It doesn't write `continue`. It goes on with the code below, which reads `closure` again:

### `case "fix"`, second half: sign, then explore

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
        const { states, parsers } = closure;
        const fixState = states[key];
        const { continuations } = fixState;
        fixState.continuations = { head: continuation, tail: continuations };
        if (continuations !== null) {
          closure = morphism;
          inputs = { state };
          continue;
        }
        const rec = { case: "rec", done: false, value: null };
        closure = combinators[key](parsers);
        inputs = {
          continuation: rec,
          state,
          morphism: { case: "tie", key, states, rec, morphism }
        };
        continue;
      }
```

- `const { states, parsers } = closure` is the new scope, if we made one. Otherwise it is the old one.
- `fixState` is the desk. Its sheet is `continuations`.
- Sign the sheet first. The constant `continuations` still holds the sheet as it was _before_.
- If it was not `null`, somebody is searching. Leave: `closure = morphism`. **This `if` is what stops left recursion.**
- Otherwise the search is ours. `combinators[key](parsers)` gives us the rules, and we call them with three things: the special card `rec`, the tray, and the note `tie`.

`tie` holds `rec` in one of its fields. So the card and the note know the same object. That is important for what follows.

### `rec`: the special card

<!-- from: code/08-next-branch.mjs -->

```js
          (value, later, after) => {
            if (rec.done) return rec.value(value, later, after);
            rec.value = { head: value, tail: rec.value };
            return after(later);
          },
```

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "rec": {
        if (closure.done) {
          closure = closure.value;
          continue;
        }
        const { value, state, morphism } = inputs;
        closure.value = { head: value, tail: closure.value };
        closure = morphism;
        inputs = { state };
        continue;
      }
```

In chapter 8 the function captured the object `rec`. Now the record _is_ that object, with a `case` added.

If `done` is false, the rules are still being explored. Put the value on the shelf, and follow the note.

If `done` is true, `closure.value` is a `concat` record, the final sheet. `rec.value(value, later, after)` was a tail call with the same three arguments that we were given. So `inputs` can stay as it is. Only `closure` changes.

### `tie`: the note after the exploration

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
      case "tie": {
        const { key, states, rec, morphism } = closure;
        const fixState = states[key];
        let values = rec.value;
        const continuation = {
          case: "concat",
          continuations: fixState.continuations
        };
        rec.done = true;
        rec.value = continuation;
        fixState.continuations = null;
        closure = morphism;
        while (values !== null) {
          closure = {
            case: "resume",
            continuation,
            value: values.head,
            morphism: closure
          };
          values = values.tail;
        }
        continue;
      }
```

All the rules of this nonterminal have been explored at this position. Line by line:

1. `let values = rec.value`: take the early values off the shelf, before we use the field for something else.
2. `continuation`: a card that says "give it to everybody on the sheet". The sheet is final now, so we can write it.
3. `rec.done = true; rec.value = continuation`: the mutation. We come to it in a moment.
4. `fixState.continuations = null`: clear the desk. The sheet is not lost. The `concat` record holds it.
5. The loop makes a chain of `resume` notes, one for each early value. After the last one comes the `morphism` that was given to `fix`.
6. `continue`, without setting `inputs`. `tie` is a morphism, so `inputs` is `{ state }`. Whatever `closure` is now, it is a morphism too, and wants the same.

### Why the mutation is there

Nearly everything in this engine makes new objects. Only two things are changed in place. One is the desk. That is no surprise: people sign, and then it is cleared. The other is `rec`, a card that was already handed out. Why?

Follow the record `rec` during the exploration. It was handed to the rules as their continuation. A `bind` put it in a `compose`. A `read` put that `compose` on the tray. So when the exploration is over, `rec` sits deep inside records that we can't find any more:

```
   on the tray:   compose ──▶ compose ──▶ rec { done: false, value: null }
                                           ▲
   on the tray:   compose ─────────────────┘
```

And only now do we know what `rec` should have been: `concat(the final sheet)`. We couldn't know it earlier, because the sheet was filled _during_ the exploration, and partly _by_ it.

We can't replace `rec` in all those places. But we don't need to. They all point to the same object, so we change the object:

```
   on the tray:   compose ──▶ compose ──▶ rec { done: true, value: ─┐ }
                                           ▲                        ▼
   on the tray:   compose ─────────────────┘       concat [ C0, compose ─▶ … ─▶ rec ]
```

Look at the last picture. For a left-recursive rule, one of the cards on the sheet leads back to `rec`. The circle is closed. It couldn't be built with new objects only, because each part needs the other one to exist first. That is [tying the knot](../../reference/glossary.md#tie-the-knot), and it is why there is a mutation.

Is it safe? It happens before the step ends. No driver ever sees a state with an open knot, unless an exception escapes in between. That is the flaw which chapter 7 showed.

## Step 5: what is left

The first call, and the constants:

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const cons = { case: "cons" };

const empty = { result: { success: false, errors: null }, continuations: null };

const identity = { case: "identity" };

const begin = (parser) =>
  apply({
    closure: parser,
    inputs: { continuation: cons, state: empty, morphism: identity }
  });

const next = (continuations, value) =>
  apply({
    closure: { case: "concat", continuations },
    inputs: { value, state: empty, morphism: identity }
  });

export { pure, bind, map, alt, fail, read, fix, begin, next };
```

`begin` was `parser(cons, empty, identity)`, and `next` was `concat(continuations)(value, empty, identity)`. The rule of step 3 gives this.

And `map`. It is still made of `bind` and `pure`, but it collects its values differently:

<!-- from: ../../research/probes/engine-v1.0.1.mjs -->

```js
const map = (morphism, ...parsers) => {
  const iterate = (tail, index) => {
    let { length } = parsers;
    if (index < length)
      return bind(parsers[index], (head) => iterate({ head, tail }, index + 1));
    // eslint-disable-next-line unicorn/no-new-array -- performance optimization
    const results = new Array(length);
    for (let list = tail; list !== null; list = list.tail)
      results[(length -= 1)] = list.head;
    return pure(morphism(...results));
  };

  return iterate(null, 0);
};
```

Ours copied the array at every step: `[...values, value]`. This one puts the values in a linked list, and turns it into an array at the end. The last value is at the front of the list, so the array is filled from the back. And it may not _change_ one array instead, because several threads can share the same beginning.

**You have now read every line of version 1.0.1.** That is not a figure of speech. The program that checks this course removes each quotation from the file, and fails if anything is left over.

## Trace it

The trace table has other columns now. We write down `closure.case` at every turn of the loop. The grammar is `bs → ε | bs b`, and we call `begin(bs)`. You know the story from chapter 6. Here is how the machine tells it:

| Turn | `closure` | What happens                                                             |
| ---- | --------- | ------------------------------------------------------------------------ |
| 1    | `fix`     | New scope. Sign with `cons`. Explore, with a `rec` and a `tie`           |
| 2    | `alt`     | Make the chain: run rule 2, run rule 1, `tie`                            |
| 3    | `run`     | Start rule 2, `map(join, bs, b)`                                         |
| 4    | `bind`    | Its first part is `bs`. Make a card, C1                                  |
| 5    | `fix`     | The desk is busy. Sign with C1, and leave                                |
| 6    | `run`     | Start rule 1                                                             |
| 7    | `pure`    | Give `""` to `rec`                                                       |
| 8    | `rec`     | Not done: put it on the shelf                                            |
| 9    | `tie`     | The sheet is final: `cons` and C1. Take `""` off the shelf               |
| 10   | `resume`  | Give `""` to the sheet                                                   |
| 11   | `concat`  | Make the chain: resume `cons`, resume C1                                 |
| 12   | `resume`  | Give `""` to `cons`                                                      |
| 13   | `cons`    | A result                                                                 |
| 14   | `resume`  | Give `""` to C1                                                          |
| 15   | `compose` | C1 asks its arrow what comes next. It is a `bind`: "read `b`, then join" |
| 16   | `bind`    | Make a card for that                                                     |
| 17   | `read`    | Put the card on the tray. Follow the note, and that is `identity`: stop  |

If you lose track of `rec` and the desk, write down only those two. They change four times:

| After turn | Sheet on the desk | `rec.done` | `rec.value`                                  |
| ---------- | ----------------- | ---------- | -------------------------------------------- |
| 1, `fix`   | `cons`            | `false`    | `null`: the shelf is empty                   |
| 5, `fix`   | C1, `cons`        | `false`    | `null`                                       |
| 8, `rec`   | C1, `cons`        | `false`    | the list with `""`: the shelf                |
| 9, `tie`   | none              | `true`     | `concat` of C1 and `cons`: no longer a shelf |

From turn 9 on, nothing in this table changes again.

[`tracer.mjs`](code/tracer.mjs) loads the real file, and adds one line to its loop that writes down the case:

<!-- run -->

```js
import { complete } from "./helpers.mjs";
import { load } from "./tracer.mjs";

const engine = complete(await load(9));
const { alt, begin, char, fix, map, next, pure, turns } = engine;
const { bs } = fix({
  bs: ({ bs }) =>
    alt(
      pure(""),
      map((x, y) => x + y, bs, char("b"))
    )
});

const state = begin(bs);
console.log(turns.splice(0).join(" "));
next(state.continuations, "b");
console.log(turns.splice(0).join(" "));
```

```text
fix alt run bind fix run pure rec tie resume concat resume cons resume compose bind read
concat resume compose pure compose pure rec concat resume cons resume compose bind read
```

**Your turn.** The second line is the token `b`. Annotate it as in the table. Where is `rec` this time, and what is different?

<details>
<summary>Answer</summary>

| Turn | `closure` | What happens                                                       |
| ---- | --------- | ------------------------------------------------------------------ |
| 1    | `concat`  | `next`: give the token to everybody who waits. There is one        |
| 2    | `resume`  | Give `b` to the card of `read`                                     |
| 3    | `compose` | Its arrow accepts the token: `pure("b")`                           |
| 4    | `pure`    | Give `b` to the card of `map`                                      |
| 5    | `compose` | Its arrow has all the values. It joins them: `pure("b")`           |
| 6    | `pure`    | Give `b` to `rec`. Rule 2 is complete                              |
| 7    | `rec`     | **Done is true.** So become the `concat` in `value`                |
| 8    | `concat`  | Make the chain for `cons` and C1                                   |
| 9–14 |           | As turns 12 to 17 above: a result, and a new read for the next `b` |

There is no `fix` in this line. Nobody comes to the desk any more. The circle that was tied at position 0 does all the work.

</details>

## Did it help?

<!-- run -->

```js
import * as library from "./09-defunctionalized.mjs";
import { complete } from "./helpers.mjs";

const { alt, begin, char, fix, map, parse, pure } = complete(library);
const { r } = fix({
  r: ({ r }) =>
    alt(
      map(() => 0, char("b")),
      map((_, n) => n + 1, char("a"), r)
    )
});

console.log(parse(r, "a".repeat(20_000) + "b"));
console.log(
  begin(alt(...Array.from({ length: 100_000 }, () => pure(1)))).result.success
);
console.log(begin(char("a")).continuations);
```

```text
[ 20000 ]
true
{
  head: {
    case: 'compose',
    arrow: [Function (anonymous)],
    continuation: { case: 'cons' }
  },
  tail: null
}
```

Both overflows are gone, and we can look into the state: a `compose` which will give its value to `cons`. There is still one function in it, `arrow`. It is yours, not ours.

Is it the same parser as before? `node check.mjs` builds 200 random grammars, and compares chapters 7b, 8 and 9 on all short inputs, position by position: the results and the errors in their order, and the number of waiting reads. They agree.

You may read that records are faster than functions. That may be true. We haven't measured it, and we don't claim it.

## Exercises

**Warm-up.** Which cases does the loop go through for `begin(pure(1))`? Write them down, and check with the tracer.

<details>
<summary>Solution</summary>

<!-- run -->

```js
import { load } from "./tracer.mjs";

const { begin, pure, turns } = await load(9);

begin(pure(1));
console.log(turns.join(" "));
```

```text
pure cons
```

`pure` calls the continuation, which is `cons`. `cons` calls the morphism, which is `identity`, and the loop ends.

</details>

**Warm-up.** Sort these from memory into parsers, continuations and morphisms: `run`, `rec`, `read`, `tie`, `compose`, `fix`, `resume`, `cons`.

<details>
<summary>Solution</summary>

Parsers: `read`, `fix`. Continuations: `rec`, `compose`, `cons`. Morphisms: `run`, `tie`, `resume`.

</details>

**Core.** Here are two filters, with one function inside each: `above(n)` is `(x) => x > n`, and `both(p, q)` is `(x) => p(x) && q(x)`. Defunctionalize them. Write `test(record, x)`.

<details>
<summary>Solution</summary>

<!-- run -->

```js
const above = (n) => ({ case: "above", n });
const both = (p, q) => ({ case: "both", p, q });

const test = (record, x) =>
  record.case === "above"
    ? x > record.n
    : test(record.p, x) && test(record.q, x);

const filter = both(above(1), above(3));

console.log([1, 2, 3, 4, 5].filter((x) => test(filter, x)));
console.log(filter);
```

```text
[ 4, 5 ]
{
  case: 'both',
  p: { case: 'above', n: 1 },
  q: { case: 'above', n: 3 }
}
```

Now a filter can be printed, or sent over a network. A function can't.

</details>

**Core.** In chapter 8 you wrote the parser `both(x, y)`, with two results:

```
(continuation, state, morphism) =>
  continuation(y, state, (later) => continuation(x, later, morphism))
```

Suppose that we want to add it to the engine as `{ case: "both", x, y }`. Write its `case`. Do you need a new record for the inner function?

<details>
<summary>Solution</summary>

<!-- sketch -->

```js
      case "both": {
        const { x, y } = closure;
        const { continuation, state, morphism } = inputs;
        closure = continuation;
        inputs = {
          value: y,
          state,
          morphism: { case: "resume", continuation, value: x, morphism }
        };
        continue;
      }
```

No. "Give this value to this continuation, and then follow this note" exists already. It is called `resume`. (This block is a piece of a loop, so it can't run alone. To try it, copy the engine to `my-09.mjs`, and add the case and the function there.)

</details>

**Stretch.** Refunctionalize. That is: go backwards. Take `case "tie"`, and write the JavaScript function that it stands for, without looking at chapter 8.

## A trap

"This is a new algorithm: a virtual machine." It is chapter 8's program. Every `case` is the body of a function, and every record is the memory of a function. If the loop confuses you, turn the record back into the function in your head.

## Explain it

In two sentences: what does `rec` point to before the knot is tied, and what afterwards?

## What breaks next

We have rebuilt version 1.0.1. It has tests, and all of them pass. Now give it this harmless grammar, and open some brackets:

```
x → y | y + x
y → a | ( x )
```

<!-- run -->

```js
import * as library from "./09-defunctionalized.mjs";
import { array, complete } from "./helpers.mjs";

const { alt, begin, char, fix, map, next } = complete(library);
const join = (...values) => values.join("");
const { x } = fix({
  x: ({ x, y }) => alt(y, map(join, y, char("+"), x)),
  y: ({ x }) => alt(char("a"), map(join, char("("), x, char(")")))
});

let state = begin(x);
for (let depth = 1; depth <= 6; depth += 1) {
  state = next(state.continuations, "(");
  console.log(depth, "open,", array(state.continuations).length, "waiting");
}
```

```text
1 open, 8 waiting
2 open, 16 waiting
3 open, 32 waiting
4 open, 64 waiting
5 open, 128 waiting
6 open, 256 waiting
```

Six brackets, 256 threads. The number doubles each time. [Chapter 10](10-shared-entries.md) asks why, and gives an answer that makes the engine _shorter_.

## Go deeper

- [Continuations and defunctionalization](../../explanation/continuations-and-defunctionalization.md) has another worked example.
- [Engine notes](../../research/engine-notes.md): the same engine, described for someone who has to change it.
- Reynolds 1972, and Danvy and Nielsen 2001, in the [bibliography](../../research/bibliography.md#program-transformation).
