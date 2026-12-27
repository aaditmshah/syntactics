# Engine notes: `src/parsers.js` at v1.0.1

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

`κ` is the *success* continuation: what to do with a value. `m` is the *next branch* continuation: what to do when this
branch has nothing more to do at this position. `State` is an accumulator threaded through every branch.

| Constructor | Meaning as a function |
| --- | --- |
| `pure v` | `κ(v, s, m)` |
| `bind p f` | `p(compose(f, κ), s, m)` |
| `compose f κ` | given `v`: `f(v)(κ, s, m)` |
| `alt p…` | run every parser with the same `κ`, chaining them through `m` |
| `fail e` | cons `e` on `s.result.errors` unless something has already succeeded; then `m(s)` |
| `read f` | cons `compose(f, κ)` on `s.continuations`; then `m(s)`. **The parser suspends here** |
| `cons` | the outermost `κ`: cons the value on `s.result.values`; then `m(s)` |
| `identity` | the outermost `m`: stop and return `s` |

`apply` is this interpreter with each closure replaced by a tagged record (`case`) and each call replaced by
an assignment to `closure`/`inputs` in a `while` loop. That is Reynolds' defunctionalization plus a trampoline, and it
is why recursion depth never touches the JavaScript stack.

`begin(p)` runs everything reachable before the first token. `next(ks, t)` resumes *all* suspended reads with
token `t`. All threads therefore advance in lockstep, one token per step: breadth-first, no backtracking.

`alt` builds its chain with a forward loop, so the **last** alternative runs first. Since results are consed, the final
list comes out in source order.

## `fix`: the interesting part

`fix` must stop left recursion (`E → E + T`) from looping. A nonterminal, once entered at a position, is *in progress*.
Entering it again at the same position must not re-run its body; it only adds one more consumer.

- `states[key] === null`: never entered in this scope. Top-level states stay `null` for ever. They are templates, so
  separate parses share nothing. The `fix` case clones the scope (sharing the entries that are already live).
- `states[key].continuations === null`: entered before in this scope, not in progress **now**. Run the body.
- `states[key].continuations !== null`: in progress at this position. Push `κ` on the list and take the next branch.

First entry runs the body with continuation `rec` and next-branch `tie`:

- `rec` with `done = false`: the body produced a value *without consuming a token* (nullable). Consumers may still be
  registering, so the value is only collected.
- `tie`: the body is exhausted at this position, so the consumer list is complete. `rec` is overwritten to become
  `concat(consumers)`, `continuations` is reset to `null`, and the collected empty values are delivered to everyone.
- `rec` with `done = true`: a later token completed the body. Deliver the value to every consumer, **including the
  left-recursive ones**, which is how the loop turns.

That overwrite is the "mutation to tie the knot": the body needs the consumer list as its continuation, but the
list is only known after running the body.

### Reading it as LR

| LR concept | Here |
| --- | --- |
| Item `A → α · B β` | a suspended continuation record |
| Closure of an item set | entering `B` once and registering all its consumers |
| Shift | `next` resuming each `read` |
| Reduce `B`, then goto | `rec` (done) → `concat`: hand the value to every item waiting on `B` |
| Parse stack | the chain of `continuation` links |
| LR automaton state | the set of continuations between two tokens (never tabulated) |

## Verified edge cases

1. **Trailing input is accepted by the documented driver.** The `parse` loop in the README, `json.ts` and the tests returns `result`
   when no continuations remain, even though tokens are left. `parse(char("a"), "ab")` succeeds with `"a"`. JSON escapes only
   because `element` ends in optional whitespace and so always has a continuation. The bug is in the driver, not in `begin`/`next`.
2. **Cyclic grammars diverge** (`S → S | a`, `S → S S | a | ε`): infinitely many derivations, so memory runs out.
3. **Hidden left recursion works** (`S → N S b | c`, `N → ε | x`), because `N`'s empty value is delivered while `S` is in progress.
4. **No sharing between siblings.** Consumers are merged only while a nonterminal is *in progress*. `X → Y | Y op X` enters `Y` twice,
   one after the other. With *d* such precedence levels there are 2^d continuations before the first token (d = 16: 65,536; about 1 s).
   The left-recursive form of the same grammar has 1.
5. **Ambiguity is enumerated, not packed.** `S → S S | a` yields Catalan-many results (n = 11: 16,796) and rejecting input costs the same.
6. **Right recursion is quadratic**: every position re-runs a completion chain of length O(n). n = 8000: about 2.8 s, against about 3 ms left-recursive.
7. **States are persistent.** `next(ks, t)` can be called repeatedly on the same `ks`. An editor could keep old states and
   re-parse from an edit. This holds because every `tie` runs before a step returns.
8. **A throwing arrow can break (7)**, by leaving `continuations` non-null in a live scope. Reasoned from the code; the first probe
   did not reach it. See the regression tests.
9. **Errors are per position.** `next` starts from `empty`, and success discards errors, so the reported errors are those
   of the furthest token reached.
10. README typo: `ParserResult` holds "errors of type `T`"; it should say `E`.
