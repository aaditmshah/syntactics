# Rivals: the parsing-library field

> Status: researched and probed on 2026-12-27 (Node 22.24.0). Audience: anyone deciding what `syntactics` should become.
> We compete with ourselves. These projects are here to learn from.

## The short version

1. **The claim "nobody else does this" needs narrowing.** Left recursion and ambiguous grammars are available elsewhere on npm, even as
   combinators. [packrattle] is the closest: a GLL combinator library, left-recursive, ambiguity-tolerant, and context-sensitive in
   our probe. [feldspar] is a typed GLL "toy". [maitreya] is a GLR parser whose grammars are built from JavaScript calls. In .NET,
   [Farkle] builds LALR(1) and IELR(1) parsers through a combinator-like API.
2. **What we did not find elsewhere** is the whole bundle: typed _and_ monadic _and_ left-recursive _and_ all parses _and_ token-by-token _and_
   resumable from any earlier state. That is a statement about the packages below, not a proof that none exists.
3. **The established alternatives are strong.** nearley already gives all parses of any grammar, streaming, with save and restore. Lezer already
   gives incremental LR parsing with error recovery. They lead us on errors, documentation and use.
4. **Our weak side is ordinary product work**: end of input, positions, recovery, packaging. See
   [enterprise readiness](../project/enterprise-readiness.md).

## How to read the tables

- **ran** means we ran it here; see [Probes](#probes). Everything else comes from the linked documentation or package.
- "not checked" means just that. It does not mean "no".
- Version, date, licence and shipped types come from `registry.npmjs.org/<package>`. "Weekly" is the `downloads.weekly` field of
  `registry.npmjs.org/-/v1/search`, read on 2026-12-27. `api.npmjs.org` is blocked by our network policy, so there is no cross-check.
- Downloads count installs, including those pulled in by other packages. They do not count people choosing a library.
- "Maintenance" is only the release record. We did not read issue trackers.

## JavaScript and TypeScript: parsing behaviour

### Combinator libraries

| Library              | Algorithm and grammar class                                  | Left recursion                                   | Ambiguity                                         | Streaming or incremental                        | Errors and recovery                                                                           |
| -------------------- | ------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **syntactics** 1.0.1 | Parallel, continuation-based; CFG, and beyond through `bind` | Yes (ran)                                        | All parses, listed one by one (ran)               | Token by token; old states can be resumed (ran) | User-defined error values, no position; no recovery                                           |
| [packrattle]         | GLL: work queue and memoization                              | Yes (ran)                                        | Accepted; `run` returns the first parse (ran)     | not checked                                     | Spans, and squiggles under the error; recovery not checked                                    |
| [feldspar]           | GLL                                                          | Yes (ran)                                        | All parses through `parseAll` (ran)               | not checked                                     | Its README: "minimal error reporting and no recovery"                                         |
| [parse-that]         | Top-down combinators, with `memoize`                         | Yes, when wrapped in `memoize` (ran)             | not checked                                       | not checked                                     | `recover(sync, sentinel)` collects several diagnostics (type declarations)                    |
| [Parsimmon]          | Its own description: "monadic LL(infinity)"                  | No: stack overflow (ran)                         | First matching alternative ([API][parsimmon-api]) | not checked                                     | Offset, line, column, expected set; rejects trailing input (ran)                              |
| [Arcsecond]          | Top-down combinators                                         | No: stack overflow (ran)                         | not checked                                       | not checked                                     | Position inside the message; trailing input accepted by `run` (ran)                           |
| [Parjs]              | Top-down combinators                                         | not checked                                      | not checked                                       | not checked                                     | Soft, hard and fatal failures; `recover`; shows the source line; rejects trailing input (ran) |
| [typescript-parsec]  | Top-down; returns several candidates                         | Direct rule overflows (ran); `lrec` folds a list | Several candidates (ran); `amb` merges them       | not checked                                     | `err` and `errd` replace a message or supply a default ([docs][tsparsec-doc])                 |
| [peberminta]         | Top-down combinators over a token array                      | not checked                                      | not checked                                       | "No streaming" (README)                         | not checked                                                                                   |
| [Masala]             | Top-down (README)                                            | README: a top-down parser that "doesn't like" it | not checked                                       | not checked                                     | Trailing input shows as accepted but not at the end (ran)                                     |

[ts-parsec] is the repository name; the npm package is `typescript-parsec`. No package called `ts-parsec` exists in the registry.

Two notes on the overlap:

- **packrattle can be context-sensitive.** Returning a parser from `map` behaved like our `bind`: a digit _n_ followed by exactly _n_ `a`s
  accepted `2aa` and rejected `2a` (ran).
- **typescript-parsec's "left recursive" is a fold.** Its documentation defines `lrec(a, b, f)` as `seq(a, rep(b))` plus a left fold.

### Generators and grammar toolkits

| Tool                        | Algorithm and grammar class                                  | Left recursion                                                       | Ambiguity                                                     | Streaming or incremental                         | Errors and recovery                                                           |
| --------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| [nearley]                   | Earley; any grammar you can write in BNF                     | Yes (ran)                                                            | All parses (ran)                                              | Streaming `feed`; `save` and `restore` (ran)     | Line, column, expected symbols; [no recovery by feeding more][nearley-parser] |
| [@etalii/lark][etalii]      | Port of Lark: Earley, LALR(1), CYK                           | Yes (ran)                                                            | Resolves, or explicit `_ambig` trees (ran)                    | Interactive LALR parser                          | Line, column, expected terminals (ran); recovery with LALR                    |
| [maitreya]                  | GLR; grammars written as JavaScript calls                    | Yes (ran)                                                            | README says yes; our probe returned one of the two parses     | Streaming `feed` (ran); incremental "not yet"    | Empty `results` and empty `errors` on bad input (ran)                         |
| [Lezer][lezer-lr]           | LR(1), "more precisely pseudo-LALR", [opt-in GLR][lezer-gen] | Yes (ran)                                                            | Build error unless marked; marked, it returned one tree (ran) | Incremental, through reusable tree fragments     | Always gives a tree, with error nodes (ran)                                   |
| [tree-sitter]               | GLR; [any CFG, best near LR(1)][ts-grammar]                  | not checked                                                          | Conflicts must be resolved or declared                        | [Incremental: re-parse shares structure][ts-adv] | "Useful results even in the presence of syntax errors"                        |
| [Jison]                     | LR(0), SLR, LALR, LR                                         | Yes (ran)                                                            | Prints a conflict, then picks one (ran)                       | not checked                                      | not checked                                                                   |
| [Ohm]                       | [PEG variant][ohm-syntax]                                    | Yes (ran)                                                            | PEG: ordered choice                                           | [Incremental `Matcher`][ohm-api] (ran)           | Line, column, expected set (ran); recovery not checked                        |
| [Peggy]                     | PEG                                                          | Rejected when generating (ran)                                       | PEG: ordered choice                                           | not checked                                      | Location and [formatted messages][peggy-docs]; rejects trailing input (ran)   |
| [Chevrotain]                | LL(k); LL(\*) through a [plugin][allstar]                    | Rejected, with the rule path (ran)                                   | [Reported when the parser is built][chev-ambig]               | not checked                                      | [Token insertion, deletion and re-sync][chev-rec]                             |
| [Langium]                   | Built on Chevrotain and its ALL(\*) plugin                   | Rejected by a grammar validator (`checkLeftRecursion` in its source) | not checked                                                   | not checked                                      | not checked                                                                   |
| [ANTLR][antlr-js] JS target | ALL(\*)                                                      | [Rewritten away in expression rules][antlr-lr]; indirect not checked | [Resolved by precedence][antlr-lr] in those rules             | not checked                                      | not checked                                                                   |
| [kison]                     | LALR(1), LL(1), LL(k)                                        | Yes with LALR, as its README example shows                           | Operator precedence                                           | not checked                                      | not checked                                                                   |
| [lr-parser-typescript]      | Minimal LR(1) (Pager)                                        | not checked                                                          | not checked                                                   | not checked                                      | not checked                                                                   |
| [parser-lr]                 | LR(0), SLR, LALR, LR(1) tables from a grammar file           | not checked                                                          | not checked                                                   | not checked                                      | not checked                                                                   |

## JavaScript and TypeScript: project facts

| Package                | Latest        | Released   | Weekly     | Licence       | Types shipped                               |
| ---------------------- | ------------- | ---------- | ---------- | ------------- | ------------------------------------------- |
| `syntactics`           | 1.0.1         | 2023-02-22 | 17         | MIT           | Yes                                         |
| `packrattle`           | 4.1.0         | 2015-08-12 | 661        | Apache-2.0    | No                                          |
| `feldspar`             | 2.2.0         | 2021-08-21 | 40         | MIT           | Yes                                         |
| `@mkbabb/parse-that`   | 2.0.0         | 2026-10-19 | 126        | None declared | Yes                                         |
| `parsimmon`            | 1.18.1        | 2021-12-20 | 561,339    | MIT           | No; `@types/parsimmon` exists               |
| `arcsecond`            | 5.0.0         | 2022-09-23 | 468,697    | MIT           | Yes (`index.d.ts` in the package)           |
| `parjs`                | 1.3.9         | 2024-07-27 | 5,316      | MIT           | Yes                                         |
| `typescript-parsec`    | 0.3.4         | 2023-03-24 | 20,313     | MIT           | Yes                                         |
| `peberminta`           | 0.10.0        | 2025-09-05 | 33,285,014 | MIT           | Yes                                         |
| `@masala/parser`       | 2.0.0         | 2025-11-19 | 1,572      | LGPL-3.0      | Yes                                         |
| `nearley`              | 2.20.1        | 2020-12-06 | 12,846,163 | MIT           | No; `@types/nearley` exists                 |
| `@etalii/lark`         | 0.4.0         | 2026-10-24 | 9,193      | MIT           | Yes, and generates typed modules            |
| `maitreya`             | 0.1.4         | 2015-11-15 | 32         | MIT           | No                                          |
| `@lezer/lr`            | 1.4.14        | 2026-12-14 | 27,227,087 | MIT           | Yes                                         |
| `web-tree-sitter`      | 0.27.3        | 2026-12-14 | 8,828,622  | MIT           | Yes                                         |
| `jison`                | 0.4.18        | 2017-09-01 | 93,074     | MIT           | No                                          |
| `@ts-jison/parser`     | 0.4.1-alpha.4 | 2026-08-31 | 667,371    | MIT           | Yes                                         |
| `ohm-js`               | 17.5.0        | 2026-02-14 | 1,030,071  | MIT           | Yes                                         |
| `peggy`                | 5.1.1         | 2026-10-20 | 692,334    | MIT           | Yes                                         |
| `chevrotain`           | 13.7.0        | 2026-12-25 | 20,159,440 | Apache-2.0    | Yes                                         |
| `langium`              | 4.5.0         | 2026-12-08 | 5,079,934  | MIT           | Yes                                         |
| `antlr4`               | 4.13.2        | 2024-08-03 | 3,340,326  | BSD-3-Clause  | Yes                                         |
| `antlr4ng`             | 3.1.0         | 2026-12-13 | 629,422    | BSD-3-Clause  | Yes                                         |
| `kison`                | 0.6.1         | 2023-01-06 | 288        | MIT           | Yes                                         |
| `lr-parser-typescript` | 1.2.0         | 2023-12-02 | 118        | MIT           | No `types` field; declaration files present |
| `parser-lr`            | 2.0.0         | 2026-09-14 | 167        | MIT           | Yes                                         |

`pegjs` (0.10.0, 2016-08-19) still has 580,224 weekly downloads; Peggy's README calls Peggy its successor.

## Elsewhere

| Library                    | Algorithm and grammar class                                    | Left recursion           | Ambiguity                 | Streaming or incremental                   | Errors and recovery                                    | Latest                            | Licence      |
| -------------------------- | -------------------------------------------------------------- | ------------------------ | ------------------------- | ------------------------------------------ | ------------------------------------------------------ | --------------------------------- | ------------ |
| [Megaparsec] (Haskell)     | Monadic combinators; context-sensitive                         | not checked              | not checked               | Cannot take input in chunks (README)       | Quotes the line; several errors through `withRecovery` | 9.8.3, 2026-09-25                 | BSD-2-Clause |
| [Earley][earley] (Haskell) | Earley, with an optimisation similar to Leo's; all finite CFGs | Yes                      | List of all parses        | "Online parse results"                     | Last position, and the expected names there            | 0.13.0.1, 2019-02-24              | BSD-3-Clause |
| [Farkle] (.NET)            | LALR(1) and IELR(1), from a combinator-like API                | not checked              | not checked               | not checked                                | not checked                                            | [7.1.1, 2026-10-12][farkle-notes] | MIT          |
| [Lark][lark] (Python)      | [Earley with SPPF, LALR(1), CYK][lark-parsers]                 | Yes                      | Picks one, or returns all | not checked                                | Interactive parser; recovery not checked               | 1.3.1, 2025-10-27                 | MIT          |
| [nom] (Rust)               | Combinators                                                    | not checked              | not checked               | Streaming: reports that it needs more data | Error lists pointing into the input                    | 8.0.0, 2025-01-26                 | MIT          |
| [winnow] (Rust)            | Combinators; grew out of nom                                   | not checked              | not checked               | not checked                                | not checked                                            | 1.0.5, 2026-11-05                 | MIT          |
| [chumsky] (Rust)           | Recursive descent; PEG, with context-sensitive combinators     | Opt-in, with memoization | not checked               | not checked                                | Recovery strategies built in; labelled patterns        | 0.14.2, 2026-11-17                | MIT          |

Sources for version and date: [Hackage][megaparsec-hackage], [PyPI][lark-pypi] and [crates.io][nom-crate]. Typing in this table is
"not checked" throughout.

Two research systems matter as much as the products:

- **Meerkat** (Scala): general combinators for all context-free grammars, building a parse forest in cubic worst-case time and space, on
  memoized continuation-passing recognizers ([Izmaylova, Afroozeh and van der Storm, PEPM 2016][meerkat]). Its technique is close to our `fix`.
- **Earley** (Haskell) states the rule we lack: a `rule` "is only ever expanded once per position", so repeated work is shared.
  Its price is that productions are [not monadic][earley], where ours are.

## Probes

Rivals were installed with `npm install --ignore-scripts` at the versions above. Timings are single runs on one shared machine: read
their shape, not their digits.

**Same ambiguous grammar, `S → S S | a`, on _n_ copies of `a`:**

| Library      | n = 8   | n = 10   | n = 12                     | What it returned              |
| ------------ | ------- | -------- | -------------------------- | ----------------------------- |
| syntactics   | 6.7 ms  | 75.0 ms  | 1007 ms                    | All parses (58,786 at n = 12) |
| nearley      | 2.2 ms  | 13.1 ms  | 79.0 ms                    | All parses (58,786)           |
| feldspar     | 10.6 ms | 28.7 ms  | 275.4 ms                   | All parses (58,786)           |
| packrattle   | 14.3 ms | 246.5 ms | Stopped by us after 60 s   | First parse                   |
| @etalii/lark | not run | not run  | 23.4 ms (n = 80: 196.4 ms) | One chosen tree               |

Enumerating is exponential for everyone, because there are that many parses. Only a shared forest or an early choice escapes it.

**A cyclic grammar, `E → E | n`, on `n`:** nearley ran out of memory, as we do. `@etalii/lark` returned a tree.

**Nesting 100,000 parentheses:** we finished in 296 ms. Parsimmon and Peggy overflowed the JavaScript stack.

**Not reached:** `docs.rs`, `ohmjs.org`, `nearley.js.org`, `langium.org`, `chevrotain.io`, `lezer.codemirror.net` and `tree-sitter.github.io` refuse
connections from here. We read the same projects' documentation in their repositories or packages instead. The Meerkat summary comes from
search extracts of the paper's page, not from reading the paper.

[packrattle]: https://www.npmjs.com/package/packrattle
[feldspar]: https://www.npmjs.com/package/feldspar
[maitreya]: https://github.com/hackwaly/maitreya
[Farkle]: https://github.com/teo-tsirpanis/Farkle
[farkle-notes]: https://raw.githubusercontent.com/teo-tsirpanis/Farkle/mainstream/RELEASE_NOTES.md
[parse-that]: https://github.com/mkbabb/parse-that
[Parsimmon]: https://github.com/jneen/parsimmon
[parsimmon-api]: https://raw.githubusercontent.com/jneen/parsimmon/master/API.md
[Arcsecond]: https://www.npmjs.com/package/arcsecond
[Parjs]: https://github.com/GregRos/parjs
[typescript-parsec]: https://github.com/microsoft/ts-parsec
[ts-parsec]: https://github.com/microsoft/ts-parsec
[tsparsec-doc]: https://github.com/microsoft/ts-parsec/blob/master/doc/ParserCombinators.md
[peberminta]: https://github.com/mxxii/peberminta
[Masala]: https://github.com/masala/masala-parser
[nearley]: https://github.com/kach/nearley
[nearley-parser]: https://github.com/kach/nearley/blob/master/docs/md/parser.md
[etalii]: https://www.npmjs.com/package/@etalii/lark
[lezer-lr]: https://www.npmjs.com/package/@lezer/lr
[lezer-gen]: https://www.npmjs.com/package/@lezer/generator
[tree-sitter]: https://github.com/tree-sitter/tree-sitter
[ts-grammar]: https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/creating-parsers/3-writing-the-grammar.md
[ts-adv]: https://github.com/tree-sitter/tree-sitter/blob/master/docs/src/using-parsers/3-advanced-parsing.md
[Jison]: https://github.com/zaach/jison
[Ohm]: https://github.com/ohmjs/ohm
[ohm-syntax]: https://github.com/ohmjs/ohm/blob/main/doc/syntax-reference.md
[ohm-api]: https://github.com/ohmjs/ohm/blob/main/doc/api-reference.md
[Peggy]: https://github.com/peggyjs/peggy
[peggy-docs]: https://github.com/peggyjs/peggy/blob/main/docs/documentation.html
[Chevrotain]: https://github.com/Chevrotain/chevrotain
[allstar]: https://github.com/langium/chevrotain-allstar
[chev-ambig]: https://github.com/Chevrotain/chevrotain/blob/master/packages/website/docs/guide/resolving_grammar_errors.md
[chev-rec]: https://github.com/Chevrotain/chevrotain/blob/master/packages/website/docs/tutorial/step4_fault_tolerance.md
[Langium]: https://github.com/eclipse-langium/langium
[antlr-js]: https://github.com/antlr/antlr4/blob/master/doc/javascript-target.md
[antlr-lr]: https://github.com/antlr/antlr4/blob/master/doc/left-recursion.md
[kison]: https://github.com/yiminghe/kison
[lr-parser-typescript]: https://github.com/mik-jozef/lr-parser-typescript
[parser-lr]: https://github.com/adamrmoss/parser-lr
[Megaparsec]: https://github.com/mrkkrp/megaparsec
[megaparsec-hackage]: https://hackage.haskell.org/package/megaparsec
[earley]: https://github.com/ollef/Earley
[lark]: https://github.com/lark-parser/lark
[lark-parsers]: https://github.com/lark-parser/lark/blob/master/docs/parsers.md
[lark-pypi]: https://pypi.org/pypi/lark/json
[nom]: https://github.com/rust-bakery/nom
[nom-crate]: https://crates.io/api/v1/crates/nom
[winnow]: https://github.com/winnow-rs/winnow
[chumsky]: https://github.com/zesterer/chumsky
[meerkat]: https://ir.cwi.nl/pub/25145/
