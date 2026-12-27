# Engine notes: `src/parsers.js`

The first part describes v1.0.1, the original engine. The [last section](#the-engine-after-v101) describes what replaced its `fix`.

> Status: verified by reading every line and by running the probes listed at the end (Node 22, 2026-12-27).
> Audience: anyone (human or LLM) about to touch or explain the engine.

## The shape before defunctionalization

Undo the hand optimisation and a parser is one function in continuation-passing style:

```
Parser A        = (κ : Continuation A, s : State, m : Morphism) → Answer
Continuation A  = (value : A, s : State, m : Morphism) → Answer
Morphism        = (s : State) → Answer          -- "what to do after this branch"
State           = { result, continuations }     -- accumulated for ONE token position
```

`κ` is the _success_ continuation: what to do with a value. `m` is the _next branch_ continuation: what to do when this
branch has nothing more to do at this position. `State` is an accumulator threaded through every branch.

| Constructor   | Meaning as a function                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| `pure v`      | `κ(v, s, m)`                                                                         |
| `bind p f`    | `p(compose(f, κ), s, m)`                                                             |
| `compose f κ` | given `v`: `f(v)(κ, s, m)`                                                           |
| `alt p…`      | run every parser with the same `κ`, chaining them through `m`                        |
| `fail e`      | cons `e` on `s.result.errors` unless something has already succeeded; then `m(s)`    |
| `read f`      | cons `compose(f, κ)` on `s.continuations`; then `m(s)`. **The parser suspends here** |
| `cons`        | the outermost `κ`: cons the value on `s.result.values`; then `m(s)`                  |
| `identity`    | the outermost `m`: stop and return `s`                                               |

`apply` is this interpreter with each closure replaced by a tagged record (`case`) and each call replaced by
an assignment to `closure`/`inputs` in a `while` loop. That is Reynolds' defunctionalization plus a trampoline, and it
is why recursion depth never touches the JavaScript stack.

`begin(p)` runs everything reachable before the first token. `next(ks, t)` resumes _all_ suspended reads with
token `t`. All threads therefore advance in lockstep, one token per step: breadth-first, no backtracking.

`alt` builds its chain with a forward loop, so the **last** alternative runs first. Since results are consed, the final
list comes out in source order.

## `fix`: the interesting part

`fix` must stop left recursion (`E → E + T`) from looping. A nonterminal, once entered at a position, is _in progress_.
Entering it again at the same position must not re-run its body; it only adds one more consumer.

- `states[key] === null`: never entered in this scope. Top-level states stay `null` for ever. They are templates, so
  separate parses share nothing. The `fix` case clones the scope (sharing the entries that are already live).
- `states[key].continuations === null`: entered before in this scope, not in progress **now**. Run the body.
- `states[key].continuations !== null`: in progress at this position. Push `κ` on the list and take the next branch.

First entry runs the body with continuation `rec` and next-branch `tie`:

- `rec` with `done = false`: the body produced a value _without consuming a token_ (nullable). Consumers may still be
  registering, so the value is only collected.
- `tie`: the body is exhausted at this position, so the consumer list is complete. `rec` is overwritten to become
  `concat(consumers)`, `continuations` is reset to `null`, and the collected empty values are delivered to everyone.
- `rec` with `done = true`: a later token completed the body. Deliver the value to every consumer, **including the
  left-recursive ones**, which is how the loop turns.

That overwrite is the "mutation to tie the knot": the body needs the consumer list as its continuation, but the
list is only known after running the body.

### Reading it as LR

| LR concept                       | Here                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| Item `A → α · B β`               | a suspended continuation record                                                          |
| Closure of an item set (loosely) | entering `B` once _while in progress_ and registering its consumers                      |
| Shift                            | `next` resuming each `read`                                                              |
| Reduce `B`, then goto            | `rec` (done) → `concat`: hand the value to every item waiting on `B`                     |
| Parse stack                      | the chain of `continuation` links                                                        |
| LR automaton state (loosely)     | the continuations between two tokens. Items aren't merged and each carries its own stack |

## Verified edge cases

1. **Trailing input is accepted by the documented driver.** The `parse` loop in the README, `json.ts` and the tests returns `result`
   when no continuations remain, even though tokens are left. `parse(char("a"), "ab")` succeeds with `"a"`. JSON escapes only
   because `element` ends in optional whitespace and so always has a continuation. The bug is in the driver, not in `begin`/`next`.
2. **Some non-cyclic grammars diverge too**: `A → ε | A A x`. The empty value is delivered after `tie` has closed the list, so the second `A`
   counts as a fresh entry, which delivers an empty value, and so on. So v1.0.1 does _not_ parse all context-free languages.
   Found by the [differential test](probes/differential.mjs).
3. **Cyclic grammars diverge** (`S → S | a`, `S → S S | a | ε`): infinitely many derivations, so memory runs out.
4. **Hidden left recursion works** (`S → N S b | c`, `N → ε | x`), because `N`'s empty value is delivered while `S` is in progress.
5. **No sharing between siblings.** Consumers are merged only while a nonterminal is _in progress_. `X → Y | Y op X` enters `Y` twice,
   one after the other. With _d_ such precedence levels there are 2^d continuations before the first token (d = 16: 65,536; about 1 s).
   The left-recursive form of the same grammar has 1. **It is also exponential in the input**: with `X → Y | Y + X`, `Y → a | ( X )`,
   every `(` doubles the threads (65,536 after 14).
6. **Ambiguity is enumerated, not packed.** `S → S S | a` yields Catalan-many results (n = 11: 16,796) and rejecting input costs the same.
7. **Right recursion can be quadratic**: if every prefix is a sentence (`S → a S | a`), every position re-runs a completion chain of length O(n). `S → a S | b` is linear. n = 8000: about 2.8 s, against about 3 ms left-recursive.
8. **States are persistent.** `next(ks, t)` can be called repeatedly on the same `ks`. An editor could keep old states and
   re-parse from an edit. This holds because every `tie` runs before a step returns.
9. **A throwing arrow breaks (7)**: it leaves `continuations` non-null in a live scope, so resuming the older state later silently
   rejects valid input. Reproduced by [exception-safety](probes/exception-safety.mjs).
10. **Errors are per position.** `next` starts from `empty`, and success discards errors, so the reported errors are those
    of the furthest token reached.
11. README typo: `ParserResult` holds "errors of type `T`"; it should say `E`.

## The engine after v1.0.1

Points 2 (non-cyclic divergence), 4 and 8 have one cause: the consumer list was open only _while the body was being explored_. The new `fix` keeps it open for the whole step:

- `entries` is a `Map` local to one call of `apply`, i.e. to one input position. It maps a nonterminal to its entry.
- First entry: create a `reduce` record holding the consumer list, and run the body with it as the continuation.
- Any later entry in the same step: join the list, and be handed the empty values already produced (`values`).
- `reduce` receives a value: remember it if still in the same step, then pass it to all consumers.

There are no scopes to clone, no `rec`/`tie` and no patching: a nonterminal's identity is its one parser object. When the step ends, nothing
adds to the map and the entries can never change again, so states are persistent even after an exception.

This is Johnson's (1995) memoised continuation-passing recogniser, applied per position, and it is closer to a true LR closure: a nonterminal is expanded once per
position whoever asks. See [prior art](prior-art.md).

|                                                     | v1.0.1         | now     |
| --------------------------------------------------- | -------------- | ------- |
| Threads after 14 `(`                                | 65,536         | 2       |
| 16 right-associative levels, before the first token | 65,536         | 1       |
| `A → ε \| A A x`                                    | diverges       | works   |
| Resuming after an exception                         | silently wrong | correct |

**Evidence.** The [differential test](probes/differential.mjs) finds no mismatch. An earlier version of this page counted 687,000 states, but the random generator of the
probe had a short cycle, so most of them were repetitions (274 to 418 distinct grammars per seed). With a working generator, three seeds gave 26,909 distinct grammars and 561,334 states, still without a mismatch. A brute-force oracle that shares no code with the engine runs in
`src/grammars.test.ts`. The _order_ of ambiguous results can differ from v1.0.1; the set does not.

**Still open.** Completion chains are not shortened (Leo 1991). Without `pack`, cyclic grammars diverge and ambiguous results are enumerated.

## `pack`: a shared packed parse forest

`pack(p)` gives `p` a `collect` continuation. Since a nonterminal's body runs **once per position**, that continuation stands for one nonterminal at one start.
Two values reaching it in the same step therefore cover the same span. The first creates a `forest` and continues with it. The rest are pushed into that
forest and stop there. This wasn't possible in v1.0.1, where siblings ran the body again with a different continuation.

- Every (nonterminal, start, end) continues at most once. So `S → S S | a` is polynomial: 25, 50, 100, 200 tokens took 12, 36, 173, 1,009 ms (one run), always with one result.
- Cyclic grammars terminate: the second arrival is the forest itself, which becomes one of its own alternatives.
- The price: the first arrival continues _before_ the alternatives are complete. A `map` or `bind` that looks inside a forest sees a partial list. So `pack` is safe when functions only store
  the forest, which is the applicative style.
- The forests of a step live in `entries`, like the nonterminals. The first version kept the forest in the `collect` record, which old states share, so an arrow that resumed
  the same state during a step split a forest in two. Both reviewers found this. [`pack-reentrancy.mjs`](probes/pack-reentrancy.mjs) checks it.
- Two property tests in `src/grammars.test.ts` check it against brute force: the exact set of derivations for non-cyclic grammars, and membership for all grammars.

## Labels

`read(arrow, label)` copies its label to the suspended continuation. `expectations(continuations)` collects them, so what could come next is known _before_ a token arrives.
