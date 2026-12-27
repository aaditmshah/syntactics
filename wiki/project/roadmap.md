# Roadmap

> The single list of what is done, what is next, and why. Update it in the change that does the work.

## Goal

A parser combinator library for recursive ascent parsing that a careful team could adopt: correct on every non-cyclic grammar, predictable in cost, clear when input is
wrong, and explained well enough that anyone can rebuild it.

## The brief, as a checklist

- [x] Read every commit, file and test; record the engine's behaviour ([engine notes](../research/engine-notes.md))
- [x] Save the prompt ([brief](original-brief.md)), CLAUDE.md and project skills
- [x] Prior art and parsing theory, from abstracts and secondary sources ([prior art](../research/prior-art.md))
- [ ] Read the two cited papers and the linked articles in full (see "Awaiting access" in the [bibliography](../research/bibliography.md))
- [x] Research on teaching ([how people learn](../research/how-people-learn.md))
- [ ] Read _Learnable Programming_
- [ ] The course ([start here](../tutorials/course/README.md))
- [x] Rivals ([survey](../research/rivals.md), [what to borrow](../research/what-to-borrow.md))
- [ ] Benchmarks
- [ ] Examples: SQL, a programming language, grammar classes, XML, indentation, the C typedef problem
- [ ] Dialectic reviews of the course, the theory and the code
- [ ] Merge everything into one branch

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

0. **Make `collect` immutable**, so that a re-entrant arrow can't split a forest. The fix is in the [code review](../research/reviews/code-review.md); the course quotes the engine, so change both.
1. **Expected tokens.** Label a `read`, so that errors and completions can be listed _before_ a wrong token arrives.
2. **Pack ambiguity.** Merge values which complete the same nonterminal over the same span. Turns exponential enumeration into polynomial work.
3. **Shorten completion chains** (Leo 1991), so that right recursion is linear.
4. **Detect cyclic grammars**, or at least stop with a clear error.
5. **Recovery by insertion**, using the labels.
6. **Trust**: npm provenance, trusted publishing, pinned actions, and turning on private vulnerability reporting on GitHub (owner only). See [enterprise readiness](enterprise-readiness.md).

## Principles for choosing

- Correctness before speed, and speed before features.
- Something a user hit (the friction logs in this folder) beats something we imagined.
- If it can be built with the public primitives, keep it out of the engine.
