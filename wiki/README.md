# The syntactics wiki

Everything we know about this library: how it works, why, how to rebuild it, and where it's going. It's organised by what you need, following
[Diátaxis](https://diataxis.fr/).

**New here? [Take the course](tutorials/course/README.md).** It starts with a ten-line parser and ends with the whole library.

| I want to…                | Go to                                                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Learn** by building     | [The course](tutorials/course/README.md)                                                                                                                 |
| **Do** something specific | [`how-to/`](how-to/)                                                                                                                                     |
| **Look up** a fact        | [The API](../README.md#api-reference), [glossary](reference/glossary.md), [benchmarks](reference/benchmarks.md)                                          |
| **Understand** the ideas  | [Continuations and defunctionalization](explanation/continuations-and-defunctionalization.md), [the parsing landscape](explanation/parsing-landscape.md) |

## Behind the scenes

- **Research**: [engine notes](research/engine-notes.md) (read these before changing the engine), [prior art](research/prior-art.md), [bibliography](research/bibliography.md),
  [rivals](research/rivals.md), [what to borrow](research/what-to-borrow.md), [performance profile](research/performance-profile.md), [how people learn](research/how-people-learn.md),
  [course design](research/course-design.md), reviews of [the course](research/reviews/course-review.md) and [the code](research/reviews/code-review.md), and runnable [probes](research/probes/).
- **Project**: [the brief](project/original-brief.md), [roadmap](project/roadmap.md), [enterprise readiness](project/enterprise-readiness.md), and friction logs from using the library
  ([languages](project/friction-languages.md), [grammars](project/friction-grammars.md)).
- **Blog**: [The list that closed too early](blog/the-list-that-closed-too-early.md), [Climbing the Chomsky hierarchy](blog/climbing-the-chomsky-hierarchy.md).

## House rules

- Say how you know: run, read, or recalled. Never invent a source or a number.
- One home for each fact. Link to it from elsewhere.
- When the library changes, change the page in the same commit.
- A tutorial teaches, a how-to solves, a reference describes, an explanation discusses. Don't mix them on one page.
