# Enterprise readiness

> Status: audit of v1.0.1 at commit `b90c490`, 2026-12-27, on Node 22.24.0. What a cautious company checks before depending on a parser.
> Marks: **Yes**, **Partly**, **No**. Each has evidence from this repository, the published package, or a probe we ran.

> **Since this audit** (the tables below aren't updated): 1, 2 and 3 of "Fix first" are fixed and tested, and `SECURITY.md` exists. Sibling precedence levels are no longer exponential, and
> ambiguity is polynomial with `pack`. Provenance, a limit on work, and supported versions are still missing.

## Fix first

1. **Named imports crash in native Node ESM.** `import { pure } from "syntactics"` type-checks, then throws `SyntaxError: Named export 'pure' not
found`. `package.json` has no `exports` and no `"type": "module"`, so Node loads the CommonJS file, whose export names it cannot detect.
2. **Trailing input is silently accepted** by the driver our README tells people to copy.
3. **Early end of input gives no error, or a misleading one.**
4. **There is no limit on work**, and small ambiguous inputs grow exponentially.
5. **There is no security policy**, and releases carry no provenance.

## Correctness and errors

| Need                            | Status     | Evidence                                                                                                                                       |
| ------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Rejects trailing input          | **No**     | README `parse` loop: `if (continuations === null) return result`. `parse(char("a"), "ab")` succeeds                                            |
| Reports early end of input      | **No**     | Parser for `ab` on `"a"`: `{ success: false, errors: null }`. JSON `{"a":` blames the valid `":"`                                              |
| Error positions                 | **No**     | `next` receives a token and no offset; `ParseError` in `src/json.ts` has only `expected` and `received`                                        |
| Errors from the furthest point  | **Partly** | `next` starts from `empty`, so errors belong to the last token read. At the end of input they can be stale (row above)                         |
| Expected-token list             | **Partly** | Users can put it in their error value. The library cannot derive it, because `read` is opaque. Duplicates are kept                             |
| Error recovery                  | **No**     | A planned feature in the README. The engine allows it: see [what to borrow](../research/what-to-borrow.md)                                     |
| Ambiguity is visible            | **Yes**    | `values` lists every parse                                                                                                                     |
| Left recursion                  | **Yes**    | Test "should correctly parse left recursive grammars"; 100,000 operators in 48 ms                                                              |
| Behaviour when user code throws | **No**     | Undocumented and untested. [Engine note 8](../research/engine-notes.md#verified-edge-cases) argues it could spoil an old state; not reproduced |

## Hostile input

Timings are single runs of `src/parsers.js` and `src/json.ts`. Growth matters, not the digits.

| Risk                             | Status        | Evidence                                                                                                               |
| -------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Deep nesting overflows the stack | **Yes**, safe | 100,000 nested parentheses in 296 ms; JSON nested 40,000 deep in 523 ms                                                |
| Ambiguous grammar                | **No**        | `S → S S \| a`: 12 tokens give 58,786 results in about 1 s. Rejecting 12 tokens costs 268 ms and returns 58,786 errors |
| Right-recursive grammar          | **No**        | Quadratic: 1,000 items 49 ms, 2,000 items 204 ms, 4,000 items 995 ms                                                   |
| Stacked precedence levels        | **No**        | 2^d threads when written right-recursively: 16 levels give 65,536 before the first token                               |
| Cyclic grammar (`S → a \| S`)    | **No**        | Runs until memory is exhausted                                                                                         |
| Limits or cancellation           | **Partly**    | None built in. The caller owns the loop, so it can stop between tokens, but not inside one step                        |
| Our JSON example                 | **Partly**    | Arrays copy on every element: 10,000 items 167 ms, 20,000 items 1,348 ms. It is an example, not a product              |
| Backtracking blow-up             | **Yes**, none | The engine never re-reads a token                                                                                      |
| Fuzz or property tests           | **No**        | `fast-check` is a dev dependency, but no test imports it                                                               |

The first four risks depend on the _grammar_. A fixed, unambiguous, left-recursive grammar avoids them. The danger is an author who does not know that,
so it belongs in the documentation as well as in the engine.

## API and packaging

| Need                               | Status  | Evidence                                                                                    |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| Typed API                          | **Yes** | `src/parsers.d.ts`, generic in token, error and value                                       |
| Types checked against the code     | **No**  | The engine is JavaScript with hand-written declarations; nothing ties one to the other      |
| Works with `require`               | **Yes** | `require("syntactics")` returns all nine functions                                          |
| Works with native ESM `import`     | **No**  | See "Fix first". Only the default import works                                              |
| `exports` map, `sideEffects`       | **No**  | Absent from `package.json`; bundlers can use the `module` field                             |
| Small                              | **Yes** | `dist/module.js` is 3,642 bytes, 1,205 gzipped                                              |
| No runtime dependencies            | **Yes** | `package.json` has only `devDependencies`                                                   |
| Supported Node versions stated     | **No**  | No `engines` field. CI runs only Node 19, an odd-numbered release that never becomes LTS    |
| Everyday combinators               | **No**  | Nine primitives; no `many`, `sepBy`, `optional`, `text` or `parse`. "Planned" in the README |
| Source maps, readable stack traces | **No**  | The build uses `--no-source-maps`, and the output is minified                               |

## Trust and supply chain

| Need                                 | Status     | Evidence                                                                                                                                         |
| ------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clear licence                        | **Yes**    | MIT, in `LICENSE` and `package.json`                                                                                                             |
| Security policy                      | **No**     | No `SECURITY.md`                                                                                                                                 |
| Provenance                           | **No**     | The registry entry for 1.0.1 has a signature but no `attestations`. Chevrotain, Peggy and Langium have them                                      |
| Publishing without long-lived tokens | **No**     | The deployment workflow uses `NPM_TOKEN`                                                                                                         |
| Pinned CI actions                    | **No**     | `actions/checkout@v3` and `actions/setup-node@v3` are movable tags                                                                               |
| Clean dependency audit               | **Partly** | No runtime dependencies to audit. `yarn audit` lists 1,219 findings, 73 critical, all in development tools; it counts one advisory once per path |
| Semantic versioning                  | **Yes**    | `semantic-release`, configured in `.releaserc.json`                                                                                              |
| Useful changelog                     | **Partly** | `CHANGELOG.md` exists and has six non-empty lines                                                                                                |
| Signs of life                        | **Partly** | Last release 2023-02-22; 17 weekly downloads. One npm maintainer                                                                                 |
| Contribution guide, support policy   | **No**     | Neither file exists                                                                                                                              |

## Documentation and tests

| Need                    | Status     | Evidence                                                                   |
| ----------------------- | ---------- | -------------------------------------------------------------------------- |
| API reference           | **Yes**    | README, with a type and an example for each function                       |
| Tutorial, how-to guides | **No**     | Not in the README. The wiki course is meant to fill this                   |
| Performance guidance    | **No**     | The README does not say to prefer left recursion, or what ambiguity costs  |
| Real examples           | **Partly** | One: JSON                                                                  |
| Tests                   | **Partly** | Three tests with 100% coverage. Coverage missed every problem on this page |
| Rejection tests         | **No**     | All three tests cover accepted input                                       |
| Benchmarks              | **No**     | None in the repository                                                     |

## Exit criteria

Call the library ready for a cautious first user when all of these hold:

- [ ] `import` and `require` both work from the packed tarball, tested in CI on every supported Node version.
- [ ] `parse` rejects trailing input, and reports a position and an expected list, including at the end of input.
- [ ] The driver accepts a limit on live threads, and the cost of each grammar shape is documented. A limit between steps cannot stop a cyclic
      grammar inside one step; that needs a check in `apply`.
- [ ] Property tests compare the engine with an independent parser on random grammars, including rejections.
- [ ] `engines` names the supported versions. Node 20 reached end of life on 2026-04-30 and 22 does on 2027-04-30 ([endoflife.date][eol]).
- [ ] `SECURITY.md` says how to report a problem and what counts as one.
- [ ] Releases use npm [trusted publishing][trusted], which adds provenance by default. It needs npm 11.5.1 and Node 22.14.0 or later, so the
      Node 19 workflow must be upgraded first.

The two dates and the npm requirements come from search extracts of the linked pages; confirm them when doing the work.

[eol]: https://endoflife.date/nodejs
[trusted]: https://docs.npmjs.com/trusted-publishers
