# What to borrow from our rivals

> Status: recommendations from [the survey](rivals.md), 2026-12-27. Read [the engine notes](engine-notes.md) first.
> "Checked" means we ran it against today's engine. "Sketch" means we reasoned from the code and built nothing.
> The Lezer guide, the Meerkat page and the "Don't Panic!" paper were seen only as search extracts: read them before building on them.
> Cost is a judgement: small, medium or large relative to this 261-line engine.

## Ranking

| #   | Idea                                                      | Seen in                                                | Value                                                         | Cost           | Evidence                             |
| --- | --------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------- | -------------- | ------------------------------------ |
| 1   | A real `parse` driver: end of input, positions, ambiguity | nearley, Parsimmon, Peggy                              | Very high. Without it, every user writes our bug again        | Small          | Checked                              |
| 2   | Labelled terminals and expected sets                      | Parsimmon, Peggy, nearley, Earley                      | Very high. Also the base for 4 and for editor completion      | Small          | Sketch                               |
| 3   | Expand each nonterminal once per position                 | Earley, GLL, Meerkat                                   | High. Removes the 2^d blow-up in ordinary precedence grammars | Medium         | Problem checked; fix is a sketch     |
| 4   | Error recovery by trying repairs side by side             | Lezer, Chevrotain, chumsky                             | High. It is on our own list of planned features               | Medium         | Deletion checked; insertion a sketch |
| 5   | Incremental sessions with checkpoints                     | Lezer, tree-sitter, Ohm, nearley                       | High for editors. The engine already allows it                | Small to begin | Checked                              |
| 6   | Merge ambiguity: `amb`, precedence, or a packed forest    | typescript-parsec, Lark, Meerkat, nearley (negatively) | High for ambiguous grammars, and for hostile input            | Large          | Problem checked; fix is a sketch     |
| 7   | A standard set of combinators, with a token stage         | Parsimmon, packrattle, typescript-parsec               | High. `many`, `sepBy`, `optional` and `token` are missing     | Small          | Follows from the API                 |
| 8   | Grammar diagnostics: cycles, conflicts, traces            | Chevrotain, Lezer, Peggy, Megaparsec                   | Medium                                                        | Medium         | Sketch                               |

> **Added later, from [Claessen's paper](bibliography.md#claessen-2004): looking ahead.** Its section 9 adds `look`, a parser that returns the remaining input without consuming it, and builds `munch` (as many symbols as possible), `longest` and `try` on it. We have longest match only in `tokenize`, before parsing.
> `look` can't be copied as it is: a parser that is fed token by token doesn't have the remaining input. Looking at _one_ token could work, by giving the next token first to those who only look, and then to those who read. They'd also have to be told when the input ends. Value: high for parsing without a tokenizer.
> Cost: medium, and it changes the engine. Evidence: a sketch, nothing was built.

Order of work: 1, 2 and 7 together, then 3, then 5 and 4. Number 6 needs 3 first.

## The ideas

### 1. A real `parse` driver

The documented loop has two faults, both checked:

- `parse(char("a"), "ab")` succeeds, because the loop returns the result when no continuations are left.
- Input that ends early gives a poor error. For `ab` on `"a"`, `errors` is `null`. For the JSON text `{"a":`, the only error says
  `oneOf` whitespace was expected but `":"` was received, although `":"` was correct. It is left over from a branch that died there.

**Mechanism.** No engine change. The driver counts tokens. If tokens remain and `continuations` is `null`, report "expected end of
input". If tokens run out while `result.success` is `false` and continuations are live, report "unexpected end of input" and drop the stale errors.
Offer the choice of one value, or an error when there are several; nearley's documentation tells its users to
[check the number of results][nearley-parser] themselves.

### 2. Labelled terminals and expected sets

Parsimmon, Peggy and nearley list what would have been accepted. We cannot, because `read` holds an opaque function: we learn what it
wanted only by feeding it a wrong token.

**Mechanism.** Add an optional `label` to the `read` record, and copy it on to the `compose` record that `read` conses on
`state.continuations`. The expected set after any token is then a walk over that list. It works _before_ an error, which gives completion
for free, and it answers "unexpected end of input, expected ...". Deduplicate it: today a rejected ambiguous input
returns one error per thread (58,786 errors for 12 tokens of `S → S S | a`, checked).

### 3. Expand each nonterminal once per position

The Haskell library Earley states the rule: a `rule` is ["only ever expanded once per position"][earley]. We share consumers only while a
nonterminal is _in progress_. `X → Y | Y op X` enters `Y` twice, so 16 such levels make 65,536 continuations before the first
token. The left-recursive form makes 1. Both checked.

**Mechanism (sketch).** `tie` closes a nonterminal by setting `continuations` back to `null`. Instead, keep the entry open until the step ends.
A late consumer joins the same consumer list, and first receives the empty values already collected in `rec.value`.

**Hard parts.** The list that `tie` freezes into `concat` must stay growable during the step, and must be sealed afterwards, or old states stop
being reusable (see 5). Sibling uses must also share one scope: the `fix` case clones the scope when a template is entered from outside, so
each entry from outside gets its own entries. Any fix needs a way to recognise "the same nonterminal at the same position" across those clones.

### 4. Error recovery by trying repairs side by side

The [Lezer guide][lezer-guide] describes trying recovery tricks alongside each other and keeping the one that works out best a few tokens later.
We already run threads in lockstep, so this suits us better than it suits a recursive descent library.

**Mechanism.** When `next(ks, t)` leaves nothing alive, `ks` is still valid.

- _Delete the token_: carry on with `ks` and the following token. Checked: `{"a":1,,"b":2}` parses to `{"a":1,"b":2}` after skipping index 7.
- _Insert a token_: call `next(ks, x)` for each likely `x`, then `next` with `t`. It needs the labels from 2, plus a sample token for each.
- _Re-sync_: skip ahead to a chosen token such as `;`, as [Chevrotain does][chev-rec].

Always cap the number of repairs. The paper [Don't Panic! Better, Fewer, Syntax Errors for LR Parsers][dont-panic] is the first thing to read.

### 5. Incremental sessions with checkpoints

States are persistent: calling `next` again on an old state gives the same answer. Checked on our JSON parser with a 60,001-character
document, keeping every state:

| Work                                  | Time           |
| ------------------------------------- | -------------- |
| Full parse                            | 508 and 629 ms |
| Edit 30,014 characters before the end | 143 ms         |
| Edit 5,014 characters before the end  | 34 ms          |
| Edit 114 characters before the end    | 1.4 ms         |

**Mechanism.** A session object keeps a state every _k_ tokens; an edit resumes from the last state before it. nearley offers the same idea as
`save` and `restore`.

**Limit.** This reuses only the text _before_ the edit. Lezer and tree-sitter also reuse trees after it. Doing that here means recognising
that two states are equivalent, which closures do not allow. Promise "resume from any point", not "incremental like tree-sitter".

### 6. Merge ambiguity

We list every parse, so work grows with their number. Lark stores them in a [shared packed parse forest][lark-parsers]; Meerkat builds one in
[cubic worst-case time][meerkat]; typescript-parsec's `amb` [merges candidates that consumed the same tokens][tsparsec-doc].

**Mechanism (sketch).** One `rec` record stands for one nonterminal at one start position. Two completions of the same `rec` in one step are the
same phrase, parsed two ways. Collect them, call a user function `merge(a, b)`, and deliver one value. Precedence is one such function; a
forest node is another.

**Hard parts.** All completions must arrive before delivery, so completions need an order, and cyclic grammars have none. The arrow in `bind` may
depend on the value, so merging must happen before it runs.

### 7. A standard set of combinators, with a token stage

`T` can be any type, so a separate lexer already fits: feed `next` token objects. What is missing is the everyday vocabulary, and a
`token` type carrying its source span. Build `many` and `sepBy` **left-recursively**, inside the library: we measured a
right-recursive list of 4,000 items at 995 ms against 14 ms for a left-recursive list of 10,000.

### 8. Grammar diagnostics

Chevrotain reports the exact left-recursive path; Lezer prints the conflicting items; Peggy and Megaparsec have tracers. For us the useful
warnings are a cycle (`S → S`, which never ends), heavy right recursion, and a growing number of threads.

**Mechanism.** `fix` receives functions, so a grammar cannot be inspected in full; whatever follows a `bind` arrow is hidden. Runtime counters are
cheap instead: the length of `continuations` after each step is the thread count, and the driver can enforce a limit on it.

## What we should not copy

| Tempting idea                                                       | Seen in                     | Why not                                                                                                                  |
| ------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Ordered choice, `try` and backtracking                              | Parsimmon, Peggy, Parjs     | `alt` runs branches in lockstep. Ordered choice hides ambiguity, and needs the input to be re-read                       |
| Left recursion rewritten into loops as the _only_ answer            | ANTLR, typescript-parsec    | Our consumer list handles it directly. Rewriting gives up the selling point                                              |
| Growing a left-recursive seed over a memo table                     | Possible in packrat parsers | It is a repair for top-down parsing. We have nothing to repair                                                           |
| Replacing the engine with recursive descent for speed               | chumsky, Chevrotain         | It would be a different library, in a field that already has good ones                                                   |
| Moving to a grammar file and generated tables as the main interface | Lezer, tree-sitter, Jison   | Grammars as ordinary typed values are why someone would choose combinators. Tables could be an optional back end         |
| Dropping `bind` to make grammars inspectable                        | Earley (Haskell)            | Context-sensitive parsing depends on it. Better: optimise the part built with `map`, and keep `bind` as the escape hatch |

The last row is a real trade. Static grammars are what let others build tables, forests and exact diagnostics. `map` is currently defined through
`bind`, so the engine cannot tell the two apart. Giving `map` its own record would let it, without taking anything from users.

[nearley-parser]: https://github.com/kach/nearley/blob/master/docs/md/parser.md
[earley]: https://github.com/ollef/Earley
[lezer-guide]: https://lezer.codemirror.net/docs/guide/
[chev-rec]: https://github.com/Chevrotain/chevrotain/blob/master/packages/website/docs/tutorial/step4_fault_tolerance.md
[dont-panic]: https://arxiv.org/pdf/1804.07133
[lark-parsers]: https://github.com/lark-parser/lark/blob/master/docs/parsers.md
[meerkat]: https://ir.cwi.nl/pub/25145/
[tsparsec-doc]: https://github.com/microsoft/ts-parsec/blob/master/doc/ParserCombinators.md
