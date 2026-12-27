# Roadmap

> The single list of what is done, what is next, and why. Update it in the change that does the work.

## Goal

A parser combinator library for recursive ascent parsing that a careful team could adopt: correct on every non-cyclic grammar, predictable in cost, clear when input is
wrong, and explained well enough that anyone can rebuild it.

## The brief, as a checklist

- [x] Read every commit, file and test; record the engine's behaviour ([engine notes](../research/engine-notes.md))
- [x] Save the prompt ([brief](original-brief.md)), CLAUDE.md and project skills
- [x] Prior art and parsing theory, from abstracts and secondary sources ([prior art](../research/prior-art.md))
- [x] Read LogicT and the linked articles ([what they say](../research/bibliography.md#cited-by-the-readme))
- [x] Read [Claessen's paper](../research/bibliography.md#claessen-2004), and run its parser and its laws against the engine
- [x] Research on teaching ([how people learn](../research/how-people-learn.md))
- [x] Read [_Learnable Programming_](../research/how-people-learn.md#bret-victor-learnable-programming), and add [the machine](../tutorials/course/machine/index.html) to the course
- [x] The course ([start here](../tutorials/course/README.md))
- [x] Rivals ([survey](../research/rivals.md), [what to borrow](../research/what-to-borrow.md))
- [x] Benchmarks
- [x] Examples: SQL, a programming language, grammar classes, XML, indentation, the C typedef problem
- [x] Dialectic reviews of [the course](../research/reviews/course-review.md) and [the code](../research/reviews/code-review.md)
- [ ] A dialectic review of the theory pages against the papers that are still unread
- [ ] A real beginner takes the course
- [x] Merge everything into one branch

## Done in the library

| Change                                 | Why                                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| One entry per nonterminal per position | v1.0.1 was exponential on ordinary grammars, diverged on some non-cyclic ones, and broke after an exception |
| `parse`                                | the documented loop accepted trailing input                                                                 |
| `tokenize`, `locate`                   | lexing by longest match, and human positions                                                                |
| Combinators and operator tables        | everyday vocabulary                                                                                         |
| `parseTolerantly`                      | error recovery, a planned feature                                                                           |
| `createSession`                        | re-parse from a checkpoint after an edit                                                                    |
| `utf8Character`                        | parsing UTF-8 bytes, a planned feature                                                                      |
| `pack`                                 | ambiguous grammars in polynomial time; cyclic grammars terminate                                            |
| Labels for `read` and `expectations`   | says what could come next, before a wrong token arrives                                                     |
| Type inference for `map`               | callers had to write the types                                                                              |
| `exports` map and a package test       | named imports crashed in Node ES modules                                                                    |

## Next, in order

1. **Speed.** We're about 60 to 70 times slower than Chevrotain on JSON, and 36 times slower than Peggy ([benchmarks](../reference/benchmarks.md)). A verified patch makes the engine
   1.5 to 2.1 times faster ([profile](../research/performance-profile.md)). It was written before `pack` and labels, so port it first. It makes the engine harder to read, and the
   course quotes the engine line by line, so decide with the owner whether the course should follow it.
2. **Lists in linear time.** `many`, `separatedBy` and the JSON example copy an array per item. 32,000 items take about 4 s.
3. **Positions.** Every syntax tree in the examples computes its spans by hand.
4. **Share parsers which weren't made by `fix`**, and don't lose semantic errors when another thread survives ([friction](friction-grammars.md)).
5. **Shorten completion chains** (Leo 1991), so that right recursion is linear.
6. **Detect cyclic grammars** that don't use `pack`, or at least stop with a clear error.
7. **Recovery by insertion**, using the labels.
8. **Labelled rules**, so that a parse state can be read and shown. The course does it outside the library, in chapter 13.
9. **Trust**: npm provenance, trusted publishing, pinned actions, and turning on private vulnerability reporting on GitHub (owner only). See [enterprise readiness](enterprise-readiness.md).
10. **Look at the next token without reading it**, for longest match without a tokenizer ([sketch](../research/what-to-borrow.md#ranking)).

## Principles for choosing

- Correctness before speed, and speed before features.
- Something a user hit (the friction logs in this folder) beats something we imagined.
- If it can be built with the public primitives, keep it out of the engine.
