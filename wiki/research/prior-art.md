# Prior art: is this the first recursive ascent combinator library?

**Short answer.** Not in the broad sense. Both "LR from combinators" and "left recursion from lists of continuations" existed before. What may be new is a particular
_combination_ of properties. We found no earlier library with all of them, but only two of the papers, Claessen's and LogicT, could be read in full, so this is a search result and not a proof.

Sources are in the [bibliography](./bibliography.md), which also says how much of each was read.

> This page compares **v1.0.1**. The current engine keeps its list of waiting continuations open until the position ends, and keeps results for latecomers. That makes it
> closer still to Johnson and to `Earley`, and removes the exponential case mentioned in the synthesis. It doesn't change the verdict.

## Thesis: yes, it is a first

- **The usual technique does not decompose.** An LR parser is built from a whole grammar: its states mix pieces of many rules. A combinator library builds parsers from
  parts, without seeing the whole. In a 2002 haskell-cafe thread, Andy Gill asked for LR parsing combinators, and the reply we saw an extract of called them a poor fit for this reason. The question came up again on comp.compilers in 2007.
- **The well-known functional LR work is not a library.** Leermakers, Sperber and Thiemann, and Hinze and Paterson turn a _given grammar_ into functions. The user does not
  assemble the parser from parser values.
- **The well-known general combinator libraries are described as top-down.** Frost, Hafiz and Callaghan; `gll-combinators`; Meerkat.
- **Searching for the phrase finds this package.** Our searches for recursive ascent combinators found `syntactics` itself and no other library using the term.

The last point is weak: it shows that nobody else uses the _name_.

## Antithesis: no, the parts all exist

### LR grammars built from combinators

- **Grempa** (Fredriksson, Haskell, 2010) is an "embedded grammar DSL and LALR parser generator". Productions are typed values joined with operators, they carry semantic
  actions, and `mkDynamicParser` builds a parser at run time. This is bottom-up parsing from combinators in the host language.
- **HaGLR** (Fernandes, Saraiva and Visser, Haskell) is generalised LR. An extract of its report says it offers GLR "in the form of parser combinators". If the full
  report bears that out, "first bottom-up combinator library" is simply false.
- **tree-sitter** grammars are JavaScript programs using [`seq`, `choice` and `repeat`](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html). They feed a generator, so this is a grammar notation more than a combinator library.

The reply "but those build tables" is fair. It narrows the claim, though: from "bottom-up combinators" to "bottom-up combinators without a table".

### The mechanism of `fix`

`fix` keeps a list of the continuations waiting for a nonterminal. The first entry runs the body; later entries only join the list.

|                        | Waiting continuations | Results kept for latecomers | How long a list accepts new members               |
| ---------------------- | --------------------- | --------------------------- | ------------------------------------------------- |
| Johnson 1995           | yes                   | yes                         | the whole parse, per input position               |
| Fredriksson's `Earley` | yes                   | yes                         | until the position ends                           |
| `syntactics`           | yes                   | no                          | until the body has been explored at that position |

These are the same idea. Johnson published it in 1995, 28 years before this package's 1.0.1 release (2023), and in continuation-passing style. In `Earley`'s source the test is
`if null ks`: has this rule been expanded at this position? In `src/parsers.js` it is `if (continuations !== null)`.

`Earley` is the strongest prior art. It is a combinator library, works online, handles left recursion, uses no tables, and stores continuations in mutable cells. Its author calls it
Earley parsing, not recursive ascent.

### The rest of the engine

- Breadth-first choice without backtracking, with a monadic `bind` in continuation-passing style: Claessen 2004. Without `fix` and `pack`, our engine and that parser [give the same values](./probes/claessen.mjs). So what this library adds to it is left recursion, packing, errors, and states as data.
- Two continuations for nondeterminism: LogicT 2005. Not only the idea: `alt`, `bind`, `pure` and `fail` are its definitions, [checked by running them](./probes/logict.mjs).
- Alternatives in parallel, each one a continuation, no stack and no table, _for LR_: Hinze and Paterson 2003.
- Nondeterministic recursive ascent: Leermakers 1991.

## Synthesis

The thesis is right that this package has an unusual position. The antithesis is right that no single part of it is new. What we can defend is narrower:

> `syntactics` brings together, in one small library, a **monadic** interface, **left recursion**, **online** breadth-first parsing with **persistent** states, and **no tables,
> no lookahead and no input positions**. We found no earlier library with all of these.

Two of those properties carry the weight:

1. **Monadic `bind`.** The grammar after a `bind` depends on a parsed value, so no table can be built ahead of time. This separates it from Grempa, HaGLR and `Earley`, whose
   interfaces are static or applicative. It does _not_ clearly separate it from Johnson's approach or Meerkat, because continuation-passing recognisers sequence naturally. That needs checking.
2. **States you can keep.** `tie` closes each list before a step ends, so an old state can be resumed again. `Earley` resets shared cells as it moves forward.

The second property has a price. Closing the list early means that a sibling arriving a moment later starts again from nothing. That makes some unambiguous LR(1) grammars take exponential time, which
Johnson's method and Earley's do not. See [the measurements](../explanation/parsing-landscape.md#does-it-handle-lrk-grammars).

### What to claim

| Claim                                                                     | Verdict                                                                                                                         |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| "The first bottom-up parser combinator library"                           | Drop it. Grempa contradicts it, and probably HaGLR.                                                                             |
| "The first recursive ascent combinator library"                           | Avoid it. It rests on the name, and [the name itself is debatable](../explanation/parsing-landscape.md#is-it-recursive-ascent). |
| "A monadic, table-free, left-recursive, online parser combinator library" | Safe, and more informative.                                                                                                     |
| "We know of no earlier library with this combination"                     | Fair, if it is dated and links here.                                                                                            |

### What would change this verdict

- Reading the HaGLR report, and the end of the 2002 and 2007 threads.
- Finding out whether Meerkat exposes a true `bind`, and whether it can run online.
- An unpublished or little-known library. Absence from a web search is weak evidence.
