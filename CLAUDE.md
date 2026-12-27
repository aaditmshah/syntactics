# Syntactics

A parser combinator library for recursive ascent parsing. `src/parsers.js` is the engine; everything else is built on it.

**Start at [wiki/README.md](wiki/README.md).** It is the project's memory. Read `wiki/research/engine-notes.md` before touching the engine, and
`wiki/project/roadmap.md` before choosing work.

## Rules

- Keep the heart: rules complete bottom-up and left recursion is natural. Never replace it with recursive descent or backtracking.
- Claims need evidence. Mark what was run, what was read, and what is only recalled. Never invent a citation or a number.
- A finding that isn't in the wiki is lost. Update the wiki in the same change.
- Small atomic commits, gitmoji style. The release notes are generated from them.
- Coverage must stay at 100%.

## Commands

- `yarn typecheck`, `yarn lint`, `yarn test`, `yarn prettier:check`, `yarn build`. They're independent, so run them in parallel. `yarn ci` runs all.
- `node --max-old-space-size=900 wiki/research/probes/differential.mjs <seed>` compares the engine with v1.0.1 (11 s; run one at a time).

## Traps

- Ambiguous or cyclic grammars can exhaust memory. Cap the heap and the time of any experiment.
- `begin`/`next` returning no continuations with tokens left means trailing input: reject it. Use `parse`.
- `parsers.js` is typed by hand in `parsers.d.ts`. Nothing checks that they agree.
