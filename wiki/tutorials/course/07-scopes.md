# 7. Whose sheet is this?

**You have:** a `fix` that finds every parse, as long as nothing goes wrong. **You will build:** a fresh set of desks for every use of a grammar. **You will be able to:** tell which part of the engine's memory is shared, and by whom.

The idea of this chapter needs six lines. The library's way of doing it is denser. In chapter 10 we will find a better one, and throw this one out. You need it only to read version 1.0.1 in chapter 9.

## From memory

1. When is a sign-up sheet final?
2. What does "tie the knot" mean in chapter 6?
3. Why can the same waiting read be continued twice?

<details>
<summary>Answers</summary>

1. When all the rules of the nonterminal have been explored at this position.
2. The card is handed out first. Its meaning is completed afterwards, when the sheet is final.
3. It is a function that changes nothing in the old state. It works on a new tray.

</details>

## Break it

At the end of chapter 6, one exception broke a grammar for ever. Here is a second way to break it, without any exception. A function given to `bind` starts _another parse_ with the same grammar, while the first is still exploring:

<!-- run -->

```js
import { alt, bind, char, fix, parse, pure } from "./06-empty-values.mjs";

let inner = null;
const grammar = fix({
  s: () =>
    alt(
      char("n"),
      bind(pure(null), () => {
        if (inner === null) {
          inner = [];
          inner = parse(grammar.s, "n");
        }
        return char("m");
      })
    )
});

console.log("outer", parse(grammar.s, "n"));
console.log("inner", inner);
```

**Predict.** Both parses read the text `n`. Each should find one result.

<details>
<summary>What it prints</summary>

```text
outer [ 'n', 'n' ]
inner []
```

The inner parse found nothing, and the outer one found its answer twice.

</details>

The inner parse came to desk `s`, and saw that somebody was searching. So it signed _the outer parse's sheet_, and left. When the outer parse found an `n`, it gave it to both cards.

Who is to blame, in both cases? Look at where `waiting` lives: `let waiting = null` is created once, by `fix`, when the grammar is made. There is **one desk for the whole world**. Every parse with this grammar uses it, whether it is running, or nested, or dead.

## The idea: the grammar is only a floor plan

> **The floor plan.** `fix` doesn't build an office any more. It draws the **floor plan** of one. Whoever comes in from the street gets an office of their own, with clean desks. Whatever happens in it, nobody else is disturbed.

But we must be careful. If _every_ visit to a desk led to a new office, we would be back in chapter 4: the second visitor would never see that a search is going on. So: a visitor from **outside** gets new desks. A visitor who comes from **inside** the same search must find the old ones.

How do we tell them apart? By the parsers they hold. Somebody from outside holds what `fix` returned. The rules are explored with a different set of parsers, which belong to their own office.

## Build it, step 1: a whole office

We already have something that builds an office: the `fix` of chapter 6. Our mistake was to call it only once. So call it again for every visitor from outside. This is [`07-offices.mjs`](code/07-offices.mjs):

<!-- from: code/07-offices.mjs -->

```js
export const fix = (combinators) => {
  const plan = {};
  for (const key of Object.keys(combinators))
    plan[key] = (continuation, state) =>
      six.fix(combinators)[key](continuation, state);
  return plan;
};
```

`plan` has no desks. If you come in by `plan.s`, a new office is built, and you go to its desk `s`. From there on, the rules get the parsers that `six.fix` made. They never see `plan`, so they always come back to the same desks.

Both failures are gone:

<!-- run -->

```js
import { alt, bind, char, fix, map, parse, pure } from "./07-offices.mjs";

let inner = null;
const grammar = fix({
  s: () =>
    alt(
      char("n"),
      bind(pure(null), () => {
        if (inner === null) {
          inner = [];
          inner = parse(grammar.s, "n");
        }
        return char("m");
      })
    )
});
console.log("outer", parse(grammar.s, "n"), "inner", inner);

let broken = true;
const { bs } = fix({
  bs: ({ bs }) =>
    alt(
      map(() => {
        if (broken) throw new Error("broken");
        return "";
      }, pure(null)),
      map((x, y) => x + y, bs, char("b"))
    )
});
try {
  parse(bs, "b");
} catch (error) {
  console.log(error.message);
}
broken = false;
console.log(parse(bs, "b"));
```

```text
outer [ 'n' ] inner [ 'n' ]
broken
[ 'b' ]
```

If this is clear, you have understood the chapter. What follows does the same job in another way.

## Build it, step 2: one desk at a time

Version 1.0.1 doesn't make all the desks at once. It makes each one when somebody first needs it. That saves desks which nobody visits, and it makes the code harder. The results are the same: `check.mjs` compares both versions on random grammars.

A set of parsers, together with the desks that they know, is called a [scope](../../reference/glossary.md#scope). This is the start of `fix` in [`07-scopes.mjs`](code/07-scopes.mjs):

<!-- from: code/07-scopes.mjs -->

```js
export const fix = (combinators) => {
  const scope = (inherited) => {
    const states = { ...inherited };
    const parsers = {};
    for (const key of Object.keys(combinators))
      parsers[key] = (continuation, state) => {
        // Never entered in this scope. Continue in a scope which can remember it.
        if (states[key] === null)
          return scope({ ...states, [key]: { waiting: null } })[key](
            continuation,
            state
          );
        const own = states[key];
```

And this is its end:

<!-- from: code/07-scopes.mjs -->

```js
  return scope(
    Object.fromEntries(Object.keys(combinators).map((key) => [key, null]))
  );
};
```

What stands in between is chapter 6, with `own.waiting` for `waiting`.

- `states` has one entry for every nonterminal.
- `fix` returns a scope in which **every entry is `null`**. That is the floor plan. These entries are never changed, so it stays clean for ever.
- Come to a desk that is `null`, and you get a new scope. It is a copy of the old one, with one real desk in place of the `null`. Then you go to that desk, in the new scope.
- `{ ...states }` copies the _entries_, not what is in them. So a desk that was already real is the same desk in both scopes. The visitor from inside finds the right sheet.

Here the picture of the office is too simple: two scopes can share a desk. Think of a scope as a **list of directions**. For every nonterminal, it says either where the desk is, or "none yet".

So `states[key]` can be one of three things. This little table is worth learning:

| `states[key]`                  | Meaning                                | What happens                        |
| ------------------------------ | -------------------------------------- | ----------------------------------- |
| `null`                         | never entered in this scope            | make a new scope, with a desk in it |
| `{ waiting: null }`            | entered before, no search going on now | make a sheet, and explore the rules |
| `{ waiting: [ … ] }` (a sheet) | a search is going on now               | sign the sheet, and leave           |

## Trace it

Take `e → t | e + t` and `t → n | ( e )`, and the input `(n)`. Which scopes are there?

| Moment                                | Visitor holds parsers of | Goes to     | Scopes afterwards                      |
| ------------------------------------- | ------------------------ | ----------- | -------------------------------------- |
| `begin(e)`                            | the floor plan           | `e`: `null` | scope 1: `e` is desk E1, `t` is `null` |
| Rule 1 of `e` needs a `t`             | scope 1                  | `t`: `null` | scope 2: `e` is **E1**, `t` is desk T1 |
| Rule 2 of `e` needs an `e`            | scope 1                  | E1: busy    | no new one. It signs                   |
| After `(`, rule 2 of `t` needs an `e` | scope 2                  | E1: free    | no new one. It starts a search at E1   |

Here are the three sets of entries. An arrow leads to a desk. Two arrows to E1 mean that both scopes use the _same_ desk:

```
floor plan      scope 1            scope 2

e: null         e: ──▶ desk E1 ◀── :e
t: null         t: null            t: ──▶ desk T1
```

**Your turn.** Continue the last row. The rules of `e` are explored after the `(`. Which parsers do they hold? Do they need a new scope for `t`?

<details>
<summary>Answer</summary>

They are explored in scope 2, so they hold the parsers of scope 2. There `t` is desk T1, a real one. So no new scope is needed, however deep the brackets go.

We can check that. `fix` calls our functions with the parsers of the current scope, so we can count how many different ones there are:

<!-- run -->

```js
import { alt, char, fix, map, parse } from "./07-scopes.mjs";

const scopes = new Set();
const join = (...values) => values.join("");
const { e } = fix({
  e: (parsers) => {
    scopes.add(parsers);
    return alt(parsers.t, map(join, parsers.e, char("+"), parsers.t));
  },
  t: (parsers) => {
    scopes.add(parsers);
    return alt(char("n"), map(join, char("("), parsers.e, char(")")));
  }
});

for (const input of ["n", "(((n)))", "n+n+n"]) {
  scopes.clear();
  parse(e, input);
  console.log(input, scopes.size);
}
```

```text
n 2
(((n))) 2
n+n+n 4
```

The last line has two more. After each `+`, rule 2 of `e` asks for a `t`. It was explored in scope 1, where `t` is `null`, so each time it gets a new scope, with a new desk for `t`. That costs a little work, and does no harm. With step 1, all three numbers would be 1.

</details>

## Exercises

**Warm-up.** Cover the table with the three values of `states[key]`. Write it down from memory. For each value, name the chapter that needed it first.

<details>
<summary>Solution</summary>

The table is [above](#build-it-step-2-one-desk-at-a-time). A sheet, `{ waiting: [ … ] }`, came in chapter 5, and so did the free desk, `{ waiting: null }`. The floor plan, `null`, is from this chapter.

</details>

**Core.** A colleague says: "You don't need scopes. Use `try { … } finally { waiting = null; }` in chapter 6." Is that right?

<details>
<summary>Solution</summary>

Half right. It repairs the exception: the desk is cleared, whatever happens. It doesn't repair the parse inside a parse. Nothing is thrown there. The inner parse finds the desk busy, as before.

There is another reason, which you can't know yet. In chapter 9 the exploration will no longer be _one function call_, so there will be no place to put the `try`.

</details>

**Stretch.** `{ ...states }` copies the entries, and shares the desks. Suppose we copied the desks and their sheets as well. Think of `e → n | t x` and `t → e y`. What would go wrong?

<details>
<summary>Solution</summary>

`begin` makes scope 1, with desk E1. Rule 2 of `e` goes to `t`, which makes scope 2, now with a _copy_ of E1. The rule of `t` needs an `e`, finds that somebody is searching, and signs the sheet: the copied one. When an `n` is found, it is given to the original sheet. The copy is never read. We don't loop, but we lose every parse that goes through `t`.

</details>

## A trap

"Scopes are what makes recursion work." They don't. Chapter 6 parsed everything that chapter 7 does. We compared the two on thousands of random grammars, and found no difference. (See the [course design](../../research/course-design.md#what-was-verified).) Scopes matter only for parses that overlap, or die half-way.

## Where this is still wrong

One case is left. If you _keep an old state_, and an exception is thrown while you continue it, that same state is damaged. It belongs to the same office:

<!-- run -->

```js
import { alt, begin, char, fix, map, next, pure } from "./07-scopes.mjs";

let broken = false;
const { s } = fix({
  s: ({ s, t }) =>
    alt(
      char("a"),
      map((_, x) => `(${x})`, char("("), t)
    ),
  t: ({ s }) =>
    alt(
      s,
      map(() => {
        if (broken) throw new Error("broken");
        return "-";
      }, pure(null))
    )
});

const old = next(begin(s).reads, "(");
console.log(next(old.reads, "(").reads.length, "waiting");

broken = true;
try {
  next(old.reads, "(");
} catch (error) {
  console.log(error.message);
}
broken = false;
console.log(next(old.reads, "(").reads.length, "waiting");
```

```text
2 waiting
broken
0 waiting
```

The same state and the same token, but another answer. Version 1.0.1 has this flaw. [Chapter 10](10-shared-entries.md) removes it.

## Explain it

In two sentences: what is the difference between the floor plan and an office?

## What breaks next

Our engine finds every parse. It cannot say why there is none:

<!-- run -->

```js
import { char, map, parse } from "./07-scopes.mjs";

console.log(
  parse(
    map((x, y) => x + y, char("a"), char("b")),
    "ax"
  )
);
```

```text
[]
```

An empty list. If this were a file with a thousand lines, we would like to know a little more. That is [chapter 7b](07b-errors.md).
