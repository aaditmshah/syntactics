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
- **reduce** is the `reduce` record passing a value to every continuation which waits for that nonterminal;
- the **stack** is the chain of `continuation` links;
- the **guess** is avoided by running all branches in step, one token at a time.

> **Two engines.** This page was first written about version 1.0.1. The engine has since changed what `fix` shares, and gained `pack`. Every number below says which engine it belongs to: **v1.0.1** or **now**. All were
> measured again on 2026-12-27 (Node 22) with [one script](../research/probes/landscape.mjs). Times are medians of three runs and vary between runs. Counts are exact.

## Where does it sit?

**Thesis.** _"This is a breadth-first simulation of the nondeterministic LR(0) automaton, with a stack of continuations, computed lazily. `fix` computes the closure of an item set. There are no tables and no lookahead."_

**Antithesis.** For v1.0.1 the word "closure" was wrong. A closure is a _set_, so each item appears once. In `X → Y | Y + X`, v1.0.1 entered `Y` twice, one after the other, and all its items appeared twice. The present engine keeps one entry for each
nonterminal at each position, so that objection has gone. Three others remain:

1. **Closure works by identity.** Only the objects which `fix` returned are entered once. Two other kinds of parser are still duplicated. Threads at one position, for grammars nested _d_ deep:

   | Now                                                                    | d = 4 | d = 8 | d = 12 |
   | ---------------------------------------------------------------------- | ----- | ----- | ------ |
   | Constants which aren't made by `fix`, each used twice by the next      | 16    | 256   | 4,096  |
   | A nonterminal with a parameter: a function which calls `fix` each time | 48    | 768   | 12,288 |
   | The same function, remembering its result for each argument            | 3     | 3     | 3      |

   In v1.0.1 the last row was the same as the one above it, so remembering didn't help.

2. **Only the closure is a set.** LR also merges the item sets themselves, with one stack over them. Here every suspended `read` is one item with its own stack. Two threads which reach the same item in different ways stay apart, unless `pack` joins them.
3. **"LR(0)" is too specific, and "stack" too simple.** The machine with expand, shift and reduce lies under LL and GLL as well. And since many consumers can share one completion, the stacks form a graph, possibly with cycles.

**Synthesis.**

> A breadth-first, lazy simulation of the nondeterministic item machine that underlies both LL and LR. The stacks are a graph of continuations. A nonterminal made by `fix` is expanded once per input position, as in Earley's algorithm, and `pack` also
> completes it once per span, as in a parser with a shared packed forest.

The earlier version of this page called Earley and GLL its nearest neighbours, "with less sharing than either". For nonterminals made by `fix` and packed, that's no longer true. It remains true of the insides of rules, and of whatever `bind` creates.

## Is it recursive ascent?

**Thesis: yes.** The behaviour _between_ tokens is bottom-up. A nonterminal's value exists only when its rule is complete, and is then passed _up_ to whoever is waiting. Left recursion is natural, with no rewriting. Published functional
versions of LR also replace the stack with continuations: Sperber and Thiemann describe a CPS version, and Hinze and Paterson represent each parallel alternative as a continuation. Leermakers' recursive ascent is nondeterministic as well, so
following several branches is no objection.

**Antithesis: no.** Recursive ascent has a definition: the mutually recursive functions are the _states of an LR automaton_. [The article which the README links](https://en.wikipedia.org/wiki/Recursive_ascent_parser) says so too. Here the mutually recursive things, the members of `fix`, are _nonterminals_, as in recursive descent. No LR state is ever built.
Rules are also expanded from the top: `begin` starts at the start symbol and works downward. And the prior work with the same central mechanism calls itself something else: memoised top-down parsing (Johnson) or Earley parsing (Fredriksson).
The present engine strengthens this objection: expanding each nonterminal once per position is what Earley's algorithm does, and it builds no LR state either.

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

needs two tokens of lookahead after `a` to choose between `A` and `B`. The engine carries two threads until `c` or `d` arrives, and returns one result. The [example grammars](../../src/examples/grammar-classes/grammar-classes.ts) include one which is LR(2) but not LR(1), and palindromes, which
aren't LR(k) for any k. A [separate program](../research/probes/classify-grammars.mjs) checks their classes for k up to 4, and the tests compare the parsers with a definition of each language on all short inputs.

**Antithesis: not in the sense people mean.** LR(k) is attractive because it promises _linear time_. In v1.0.1 the failure was dramatic. Here is an ordinary unambiguous expression grammar. One token of lookahead is enough for LR:

```text
X → Y | Y + X            Y → a | ( X )
```

Suspended threads after n opening parentheses, and the time to parse `a` inside n pairs:

| Grammar          | Engine | Threads for n = 1, 2, 3, 12 | n = 10     | n = 14     | n = 16     | n = 4,000 |
| ---------------- | ------ | --------------------------- | ---------- | ---------- | ---------- | --------- |
| `X → Y \| Y + X` | v1.0.1 | 8, 16, 32, 16,384           | 20 ms      | 493 ms     | 2,272 ms   | hopeless  |
| `X → Y \| Y + X` | now    | 2, 2, 2, 2                  | under 1 ms | under 1 ms | under 1 ms | 18 ms     |
| `X → Y \| X + Y` | v1.0.1 | 2, 2, 2, 2                  | under 1 ms | under 1 ms | under 1 ms | —         |
| `X → Y \| X + Y` | now    | 2, 2, 2, 2                  | under 1 ms | under 1 ms | under 1 ms | 16 ms     |

That exponential is gone. A milder cost isn't. It depends on whether a prefix of the input is already complete. Both engines complete exactly the same number of rules here:

| Grammar            | Class                | Rules completed for n = 500, 1,000, 2,000 | Growth    | Time now, n = 2,000 |
| ------------------ | -------------------- | ----------------------------------------- | --------- | ------------------- |
| `S → S a \| a`     | LR(1)                | 499; 999; 1,999                           | linear    | 1 ms                |
| `S → a S \| b`     | LL(1)                | 500; 1,000; 2,000                         | linear    | 3 ms                |
| `S → a S \| a`     | LL(2) and LR(1)      | 124,750; 499,500; 1,999,000               | quadratic | 256 ms              |
| `S → ( S ) S \| ε` | LL(1), input `()()…` | 31,375; 125,250; 500,500                  | quadratic | 48 ms               |
| even palindromes   | not LR(k)            | 62,500; 250,000; 1,000,000                | quadratic | 841 ms              |

In the third grammar every prefix is a sentence, so each token triggers a chain of completions back to the start. The fourth is the sharpest counterexample: it's **LL(1)**, the easiest class there is, and it takes quadratic time.
Times can grow a little faster than the counts, which we attribute to garbage collection but haven't checked. Leo's 1991 algorithm shows that linear time on every LR(k) grammar is possible _without_ lookahead.

**Synthesis.** Separate _what is accepted_ from _what it costs_:

- **Correctness:** yes. It accepts every LR(k) grammar and gives the one parse. This follows from exploring all branches. It's supported by a comparison with brute force on thousands of random grammars, but it isn't proved.
- **Cost:** the old verdict, "no polynomial guarantee", no longer holds for unambiguous grammars whose nonterminals are all made by `fix`. We expect at worst **quadratically** many completed rules. The argument: if a grammar has no useless rules, then a nonterminal which
  is entered at one position and completed at another has only one derivation between them, because two would give some sentence two parses. The same is true of half-finished rules. So each position adds at most a multiple of n of either.
  That's Earley's bound, it fits the counts above, and it's an argument and not a proof. It's still not LR(k)'s linear time.

So say "parses LR(k) grammars without lookahead, in linear time if completions don't pile up and, we expect, in quadratic time otherwise".

## What ambiguity costs

**Thesis.** `pack` makes ambiguous grammars cheap: one result, in roughly cubic time.

Without it, the results of `S → S S | a` are listed. There are 1,430, 4,862 and 16,796 for n = 9, 10 and 11, and input which is rejected by its last token costs as much as input which is accepted. With `pack` there's one result:

| Packed grammar                          | Rules completed for n = 25, 49, 97 | Exponent, from the last two | Time for n = 97 |
| --------------------------------------- | ---------------------------------- | --------------------------- | --------------- |
| `S → S S \| a`                          | 2,600; 19,600; 152,096             | 3.0                         | 49 ms           |
| `S → S S S \| a`                        | 2,366; 32,500; 480,200             | 3.9                         | 176 ms          |
| `S → S S S S \| a`                      | 1,716; 38,760; not run             | 4.6                         | not run         |
| `S → S S S S \| a`, prefixes packed too | 972; 6,936; 52,272                 | 2.9                         | 23 ms           |

**Antithesis.** "Cubic" describes the first grammar and not `pack`. A rule with _k_ ambiguous nonterminals is completed once for every way to place its _k_ − 1 inner boundaries and two ends, so the cost grows like n^(k+1). The degree depends on the grammar. Parsers which
are cubic for _all_ grammars split long rules into pairs. The engine can't, because a rule is a chain of opaque functions. The user can, as the last row shows, by giving every prefix of the rule its own packed nonterminal. Three more limits:

- `pack` is opt-in. An ambiguous nonterminal without it still lists its results.
- It merges by identity. One `pack(p)` used twice outside of `fix` gives two forests.
- It weakens `map` and `bind`. In `aaaa`, a `map` which looked inside the finished forest saw 1 alternative out of 3, because the others arrived later. So a forest can't be filtered or counted during parsing.

**Synthesis.** With `pack` on every ambiguous nonterminal, the cost is **polynomial, with a degree which depends on the longest rule**, and cubic if rules have at most two nonterminals. In return, functions must treat a forest as sealed until parsing ends.

### Cyclic grammars

**Thesis.** Cyclic grammars such as `S → S | a` have infinitely many derivations, so a parser which lists them can't stop. Neither engine does without `pack`.

**Antithesis.** With `pack` they finish. `S → S S | a | ε` gave one result for 48 tokens in 3 ms. A random test in `src/grammars.test.ts` compares acceptance with brute force for all grammars, including cyclic ones. It isn't even
necessary to pack every nonterminal: `S → T`, `T → S | a` finishes with `pack` in `S` alone, because the only cycle goes through it.

**Synthesis.** Packed cyclic grammars terminate if every cycle passes through a `pack`, because a pack continues only once per span. What comes back is finite, but it stands for infinitely many trees: a forest which contains itself. The test checks _acceptance_ for cyclic grammars, not the forest. And the
difficulty hasn't vanished. It has moved to whoever walks through the forest, who must now watch for loops.

### Practical advice

- **Prefer left recursion**: `X → X + Y`, not `Y + X`. It no longer decides between milliseconds and never, but it's linear where right recursion can be quadratic.
- **Make every reused parser with `fix`,** and remember those which depend on an argument. Otherwise, factor out common beginnings by hand.
- **Avoid needless ambiguity.** If you need it, [pack it](../how-to/handle-ambiguity.md), and keep the packed rules short.

## Reproducing the numbers

```sh
node --max-old-space-size=900 wiki/research/probes/landscape.mjs
```

It runs every measurement on both engines and takes about two minutes. [classify-grammars](../research/probes/classify-grammars.mjs) checks the classes.

See also: [prior art](../research/prior-art.md), [bibliography](../research/bibliography.md), [continuations and defunctionalization](./continuations-and-defunctionalization.md), and [climbing the Chomsky hierarchy](../blog/climbing-the-chomsky-hierarchy.md).
