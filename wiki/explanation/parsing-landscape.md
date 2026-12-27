# The parsing landscape, and where this library sits

A grammar says which strings belong to a language. A parser takes a string and recovers _how_ the grammar produces it. Parsing algorithms differ mostly in one thing:
**what they do when they do not yet know which rule applies.** They can guess, wait, look ahead, or follow every possibility.

Two running examples:

```text
E → E + T | T          left-recursive: E begins with E
X → Y | Y + X          right-recursive: X ends with X
```

## Two pictures of the same work

**Items.** Put a dot in a rule to mark progress. `E → E • + T` means "we have an `E`, and now need a `+`".

**A nondeterministic machine.** Every method below can be seen as controlling one machine, which holds a stack of items and has three moves:

- **expand**: the dot is before a nonterminal, so start one of its rules;
- **shift**: the dot is before a token, so read it and move the dot;
- **reduce**: the dot is at the end, so go back to whoever asked for this nonterminal and move _their_ dot.

The machine must guess which rule to expand. The families differ in how they remove the guess.

## The families

| Method                       | When it commits to a rule                               | Handles left recursion? | Which grammars                             |
| ---------------------------- | ------------------------------------------------------- | ----------------------- | ------------------------------------------ |
| **LL(k)**, recursive descent | at the _start_ of the rule, after seeing up to k tokens | no                      | the LL(k) ones                             |
| **Left-corner**              | after its _first_ symbol                                | yes                     | between LL and LR                          |
| **LR(0)**                    | at the _end_ of the rule, with no lookahead             | yes                     | few in practice                            |
| **LR(k)**, recursive ascent  | at the end, after k more tokens                         | yes                     | all LR(k) ones                             |
| **GLR**                      | never: runs LR and splits on conflict, sharing stacks   | yes                     | all context-free (details vary by version) |
| **Earley**                   | never: keeps every live item at each position           | yes                     | all context-free                           |
| **GLL**                      | never: runs LL and splits, sharing stacks               | yes                     | all context-free                           |

This table is textbook background, written from general knowledge. The sources for each method are in the [bibliography](../research/bibliography.md#parsing-foundations).

Some words on each:

- **Recursive descent** turns each _nonterminal_ into a function. `E` begins by calling `E`, so left recursion never ends. Ordinary parser combinators are recursive descent. They usually add backtracking.
- **LR(0)** takes every item the machine could be in and treats the whole _set_ as one state. To complete a set, add the rules of every nonterminal that has a dot before it. This is the **closure**.
  Left recursion is harmless, because adding `E`'s rules to a set that has them changes nothing. All sets are normally computed before parsing and stored in a table.
- **LR(k)** also uses the next k tokens to choose between finishing a rule and continuing.
- **Recursive ascent** is LR with each _state_ (each item set) as a function in place of a table row.
- **GLR** follows all actions when the table offers several, and merges the stacks where they agree (a _graph-structured stack_).
- **Earley** builds the item sets while parsing. Each item remembers the position where it began. It can be described as LR with item sets computed on demand, or as top-down parsing with a memory.
- **GLL** is generalised recursive descent. Calls to the same nonterminal at the same position share one stack node, which stores a list of return points.

The last two show that the border between "top-down" and "bottom-up" is not sharp. Pepper's report goes further in its title: "LR Parsing = Grammar Transformation + LL Parsing".

## What this library does

The [engine notes](../research/engine-notes.md) explain the code line by line. In terms of the machine above:

- **expand** is entering a parser made by `fix`;
- **shift** is `read` suspending, then `next` resuming it;
- **reduce** is `rec` passing a value to `concat`, which hands it to every waiting continuation;
- the **stack** is the chain of `continuation` links;
- the **guess** is avoided by running all branches in step, one token at a time.

## Where does it sit?

**Hypothesis to test:** _"This is a breadth-first simulation of the nondeterministic LR(0) automaton, with a stack of continuations, computed lazily. `fix` computes item-set closure for in-progress nonterminals. There
are no tables and no lookahead."_

**What survives.** Breadth-first, lazy, no tables, no lookahead: all are plain in the code. `begin` never sees a token, and `next` sees exactly one.

**What does not:**

1. **"The nondeterministic LR(0) automaton" is not specifically LR.** The machine with expand, shift and reduce lies under LL and GLL as well. What makes a parser LR is the step from single items to _sets_ of items, with one stack
   over those sets. This engine never takes that step. Each suspended `read` is one item with its own stack.
2. **`fix` is not a full closure.** Closure makes a _set_, so each item appears once. `fix` only prevents a nonterminal from re-entering _itself_ while it is still being explored. In `X → Y | Y + X`, `Y` is entered twice,
   one after the other, and all its items appear twice. The engine cannot merge them later either, since continuations are opaque.
3. **"Stack" is too simple.** Several consumers can share one completion, and a left-recursive rule's completion includes a consumer that leads back to the same completion. The structure is a graph, possibly with cycles.

**Refined statement:**

> A breadth-first, lazy simulation of the nondeterministic item machine that underlies both LL and LR. Stacks are graphs of continuations. `fix` shares a nonterminal's expansion only
> while that expansion is in progress: enough to make left recursion finite, but not enough to form true item sets.

Its nearest neighbours are Earley and GLL, with less sharing than either.

## Is it recursive ascent?

**Thesis: yes.** The behaviour _between_ tokens is bottom-up. A nonterminal's value exists only when its rule is complete, and is then passed _up_ to whoever is waiting. Left recursion is natural, with no rewriting. Published functional
versions of LR also replace the stack with continuations: Sperber and Thiemann describe a CPS version, and Hinze and Paterson represent each parallel alternative as a continuation. Leermakers' recursive ascent is nondeterministic as well, so
following several branches is no objection.

**Antithesis: no.** Recursive ascent has a definition: the mutually recursive functions are the _states of an LR automaton_. Here the mutually recursive things, the members of `fix`, are _nonterminals_, as in recursive descent. No LR state is ever built.
Rules are also expanded from the top: `begin` starts at the start symbol and works downward. And the prior work with the same central mechanism calls itself something else: memoised top-down parsing (Johnson) or Earley parsing (Fredriksson).

**Synthesis.** Two different things are being named.

- _How values flow_: upward, on completion, to all waiting consumers. That is ascent.
- _How the program is organised_: one definition per nonterminal, expanded from the top. That is descent.

"Recursive ascent" is a helpful description of the first and a wrong one of the second. A reader who knows the term will expect LR states and will not find them. We suggest:

> _A monadic parser combinator library that parses breadth-first and completes rules bottom-up, in the style of Earley and GLL parsers._

"Bottom-up", as the README's first line has it, is defensible with that explanation. "Recursive ascent parsers" in the feature list is best softened to "related to recursive ascent".

## Does it handle LR(k) grammars?

**Thesis: yes, for every k.** In place of looking ahead, the engine keeps both possibilities and lets the next tokens remove the wrong one. The grammar

```text
S → A b c | B b d        A → a        B → a
```

needs two tokens of lookahead after `a` to choose between `A` and `B`. The engine carries two threads until `c` or `d` arrives, and returns one result. It goes further than LR(k): even-length palindromes, which are not LR(k)
for any k, work too. An LR(k) grammar is unambiguous, so it also cannot contain the cyclic rules that make this engine diverge (assuming no useless rules).

**Antithesis: not in the sense people mean.** LR(k) is attractive because it promises _linear time_. Here is an ordinary unambiguous expression grammar. One token of lookahead is enough for LR:

```text
X → Y | Y + X            Y → a | ( X )
```

Suspended threads after each opening parenthesis, and time to parse `a` inside n pairs (Node 22, one run, times approximate):

| Grammar          | Threads after 1, 2, 3 … 12 `(` | n = 10     | n = 14     | n = 16     |
| ---------------- | ------------------------------ | ---------- | ---------- | ---------- |
| `X → Y \| Y + X` | 8, 16, 32 … 16,384             | 28 ms      | 386 ms     | 1,383 ms   |
| `X → Y \| X + Y` | 2, 2, 2 … 2                    | under 1 ms | under 1 ms | under 1 ms |

The first is **exponential in the length of the input**. Each `(` is read by both copies of `Y`, and each copy enters `X` again. Earley's algorithm is at worst quadratic on unambiguous grammars.

Right recursion has a second, milder cost, which depends on whether a prefix of the input is already a complete sentence:

| Grammar        | n = 2,000 | n = 4,000 | n = 8,000 | Growth          |
| -------------- | --------- | --------- | --------- | --------------- |
| `S → a S \| a` | 186 ms    | 744 ms    | 3,746 ms  | about quadratic |
| `S → a S \| b` | 2 ms      | 4 ms      | 8 ms      | linear          |
| `S → S a \| a` | 2 ms      | 1 ms      | 3 ms      | linear          |

In the first grammar every prefix is complete, so each token triggers a chain of completions back to the start. In the second, that chain runs once, at the end. Leo's 1991 algorithm shows that linear time on every LR(k) grammar is possible _without_ lookahead.

**Synthesis.** Separate _what is accepted_ from _what it costs_:

- **Correctness:** yes. It accepts every LR(k) grammar and gives the one parse. This follows from exploring all branches. We have argued it and tried examples, not proved it.
- **Efficiency:** no. It does not have LR(k)'s linear-time guarantee, nor even a polynomial one.

So say "parses LR(k) grammars, and all other non-cyclic context-free grammars, without lookahead", and in the same place say that the cost depends on how the grammar is written.

### Practical advice

- **Prefer left recursion**: `X → X + Y`, not `Y + X`.
- **Factor out common beginnings.** Write `Y` followed by an optional `+ X`, so that `Y` is entered once.
- Avoid needless ambiguity: every parse is listed separately.

## Reproducing the numbers

```js
import { pure, map, alt, fail, read, fix, begin, next } from "./src/parsers.js";

const char = (c) => read((t) => (t === c ? pure(c) : fail(c)));
const list = (...values) => values;

const { X } = fix({
  X: ({ X, Y }) => alt(Y, map(list, Y, char("+"), X)),
  Y: ({ X }) => alt(char("a"), map(list, char("("), X, char(")")))
});

let state = begin(X);
for (const token of "((((((") {
  state = next(state.continuations, token);
  let threads = 0;
  for (let k = state.continuations; k !== null; k = k.tail) threads += 1;
  console.log(threads); // 8, 16, 32, 64, 128, 256
}
```

Swap the order to `map(list, X, char("+"), Y)` and it prints 2 each time.

See also: [prior art](../research/prior-art.md), [bibliography](../research/bibliography.md), and [continuations and defunctionalization](./continuations-and-defunctionalization.md).
