# Continuations and defunctionalization

`src/parsers.js` is one `while` loop over objects with a `case` field. It looks like a small virtual machine, but it was not designed as one. It is what you get by
taking a short functional program and applying three standard transformations. This page does the same to a tiny example, then to a tiny parser.

You can run every snippet in Node, in order, in one file. The comments show the real output.

## 1. A continuation is "what to do next"

```js
const sum = (n) => (n === 0 ? 0 : n + sum(n - 1));

console.log(sum(4)); // 10
```

After `sum(n - 1)` returns, there is still work to do: add `n`. JavaScript remembers that on its call stack. In **continuation-passing style** (CPS) we remember it ourselves, in a function called `k`:

```js
const sumK = (n, k) => (n === 0 ? k(0) : sumK(n - 1, (rest) => k(n + rest)));

console.log(sumK(4, (value) => value)); // 10
```

`sumK` never returns to do more work. Every call is the last thing its function does. The "stack" is now a chain of closures, each holding the next `k`.

This gives us control. A function that holds its own continuation can call it once, never, many times, or _store it for later_. A parser wants all four: succeed, fail, be ambiguous, wait for a token.

## 2. Defunctionalization: closures become data

Look at which continuations `sumK` ever creates. There are two: the initial one, and "add `n`, then continue with `k`". So we do not need functions. We need two kinds of record, and one function that knows what each kind means:

```js
const applyK = (k, value) =>
  k.case === "done" ? value : applyK(k.next, k.n + value);

const sumD = (n, k) =>
  n === 0 ? applyK(k, 0) : sumD(n - 1, { case: "add", n, next: k });

console.log(sumD(4, { case: "done" })); // 10
```

This is **defunctionalization**, from Reynolds' 1972 paper on definitional interpreters. The recipe:

1. Find every place that creates a closure.
2. Give each one a tag. Store the variables it captured as fields.
3. Write one `apply` function that switches on the tag.

In `src/parsers.js` the tags are the `case` names, and the function is really called `apply`.

## 3. The trampoline: calls become a loop

The previous versions still overflow the stack, because JavaScript engines such as Node's do not remove finished tail calls:

```js
const attempt = (f) => {
  try {
    return f();
  } catch (error) {
    return error.constructor.name;
  }
};

console.log(attempt(() => sumK(1_000_000, (value) => value))); // RangeError
console.log(attempt(() => sumD(1_000_000, { case: "done" }))); // RangeError
```

But every call is a tail call, so it can be replaced by "change the variables and go round again":

```js
const sumLoop = (start) => {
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

console.log(sumLoop(1_000_000)); // 500000500000
```

The pending work is now on the heap. A more general way is a **trampoline**: each function returns a description of the next call, and a loop performs it.

```js
const trampoline = (step) => {
  while (typeof step === "function") step = step();
  return step;
};

const sumT = (n, k) =>
  n === 0 ? () => k(0) : () => sumT(n - 1, (rest) => () => k(n + rest));

console.log(trampoline(sumT(1_000_000, (value) => value))); // 500000500000
```

In `apply`, the next call is described by two variables, `closure` (what to call) and `inputs` (its arguments). Every `case` ends by setting them and writing `continue`.

One limit: the loop protects _the library's_ recursion. A user's function given to `bind` or `read` still runs on the JavaScript stack, and can overflow it on its own.

## 4. Codensity: why `bind` should take the continuation

Suppose a parser is a tree: either finished, or waiting for a token. `bind` must walk to the end of the first tree to attach the second:

```js
let steps = 0;
const done = (value) => ({ done: true, value });
const get = (next) => ({ done: false, next });

const bindTree = (tree, f) => {
  steps += 1;
  return tree.done ? f(tree.value) : get((t) => bindTree(tree.next(t), f));
};

const item = get(done); // reads one token
const feed = (tree, n) => {
  for (let i = 0; i < n; i += 1) tree = tree.next("a");
  return tree.value;
};

const leftNested = (n) => {
  let parser = item;
  for (let i = 1; i < n; i += 1) parser = bindTree(parser, () => item);
  return parser;
};

for (const n of [100, 200, 400]) {
  steps = 0;
  feed(leftNested(n), n);
  console.log(n, steps); // 100 5049, 200 20099, 400 80199
}
```

Twice the input costs four times the work: every token passes through all the pending `bind`s. The cure is to represent a parser as _a function that takes its continuation_:

```js
const lift = (tree) => (k) => bindTree(tree, k);
const bindK = (parser, f) => (k) => parser((value) => f(value)(k));

const leftNestedK = (n) => {
  let parser = lift(item);
  for (let i = 1; i < n; i += 1) parser = bindK(parser, () => lift(item));
  return parser(done);
};

for (const n of [100, 200, 400]) {
  steps = 0;
  feed(leftNestedK(n), n);
  console.log(n, steps); // 100 200, 200 400, 400 800
}
```

Now it is linear. `bindK` does not walk anything; it only makes a longer continuation. Wrapping a monad this way is called the **codensity** construction, and Voigtländer's 2008 paper analyses the speed-up. Claessen had derived it for a parser in 2004, for the same reason, and noted that it was already well known.

Compare the engine's `bind` case. It does not inspect the parser. It pushes `{ case: "compose", arrow, continuation }` and carries on. That is `bindK`, defunctionalized.

## 5. A parser with two continuations

Now the real shape. A parser receives:

- `k`: what to do with a value;
- `state`: what this step has collected so far;
- `m`: what to do once this branch can go no further on the current token.

```js
const pure = (value) => (k, state, m) => k(value, state, m);
const fail = () => (k, state, m) => m(state);
const bind = (parser, f) => (k, state, m) =>
  parser((value, state2, m2) => f(value)(k, state2, m2), state, m);
const alt = (p, q) => (k, state, m) => p(k, state, (state2) => q(k, state2, m));
const read = (f) => (k, state, m) =>
  m({
    ...state,
    waiting: [...state.waiting, (t, state2, m2) => f(t)(k, state2, m2)]
  });

const empty = { values: [], waiting: [] };
const emit = (value, state, m) =>
  m({ ...state, values: [...state.values, value] });
const stop = (state) => state;

const begin = (parser) => parser(emit, empty, stop);
const next = (waiting, token) =>
  waiting.reduceRight((m, w) => (state) => w(token, state, m), stop)(empty);
```

`read` is the key. It does _not_ call `k`. It stores a function that would call it, then lets the other branches run. All branches therefore stop at the same token:

```js
const char = (c) => read((t) => (t === c ? pure(c) : fail()));
const two = (a, b) => bind(char(a), (x) => bind(char(b), (y) => pure(x + y)));

let state = begin(alt(two("a", "b"), two("a", "c")));
console.log(state.waiting.length); // 2
state = next(state.waiting, "a");
console.log(state.waiting.length); // 2
state = next(state.waiting, "c");
console.log(state.values, state.waiting.length); // [ 'ac' ] 0
```

Both branches read `a` once, together. Nothing was read twice, so there was no backtracking.

`m` is the failure continuation of [LogicT](../research/bibliography.md#kiselyov-shan-friedman-and-sabry-2005-logict), where `alt` and `fail` have the same definitions. What differs is the use. In a search, the failure continuation runs if another answer is needed. Here it always runs, whether the branch
succeeded, failed or suspended.

## 6. From here to `src/parsers.js`

Apply section 2 to section 5: give every closure a tag.

| Closure in section 5                                           | Record in `src/parsers.js`                         |
| -------------------------------------------------------------- | -------------------------------------------------- |
| the function returned by `pure`, `fail`, `bind`, `alt`, `read` | the record of the same name                        |
| `(value, state2, m2) => f(value)(k, state2, m2)` in `bind`     | `compose` with `arrow`, `continuation`             |
| the function stored by `read`                                  | also `compose`: a token is just a value to pass on |
| `(state2) => q(k, state2, m)` in `alt`                         | `run`                                              |
| `(state) => w(token, state, m)` in `next`                      | `resume`                                           |
| the whole chain built by `next`                                | `concat`                                           |
| `emit`                                                         | `cons`                                             |
| `stop`                                                         | `identity`                                         |

Then apply section 3, and the calls become assignments to `closure` and `inputs`. (The real `alt` takes any number of parsers and runs the last one first, so that prepending results leaves them in order.)

Three records have no counterpart above: `fix`, `rec` and `tie`. They add left recursion, by letting a nonterminal collect a _list_ of continuations while it is being entered. The
[engine notes](../research/engine-notes.md) explain them, and [the parsing landscape](./parsing-landscape.md) relates them to Earley and GLL.

## Why bother?

- **Stack safety.** 100,000 left-nested `bind`s run without overflow in the real library.
- **Suspension for free.** A continuation in a list _is_ a paused parser. `next` resumes it.
- **Visible state.** You can print a record. You cannot print a closure's captured variables.

The cost is readability: one function's logic is spread over several `case`s. When the loop confuses you, go backwards. Turn each record into the function it stands for, and you are back at section 5.
That reverse step also has a name: **refunctionalization**.

Sources are in the [bibliography](../research/bibliography.md#program-transformation).
