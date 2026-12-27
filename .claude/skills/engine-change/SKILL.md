---
name: engine-change
description: Change src/parsers.js safely. Use for any edit to the parsing engine, its performance, or the semantics of fix, alt, read, bind, begin or next.
---

1. Read `wiki/research/engine-notes.md`. State which edge case the change touches.
2. Write a failing test, or a probe in `wiki/research/probes/`, before changing anything.
3. Make the change, then run typecheck, lint, tests with coverage, and the build.
4. Run `wiki/research/probes/differential.mjs` with three seeds, one at a time. Mismatches must be 0. "Only old over budget" is expected; "new over budget" must not grow.
5. Run `hostile-input.mjs` and `exception-safety.mjs`.
6. Measure before and after, several runs each. Don't claim a speedup from one run.
7. Update the engine notes and commit.
