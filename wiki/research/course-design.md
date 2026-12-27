# Course design: rebuilding syntactics from first principles

> Status: design, 2026-12-27. The evidence is in [how-people-learn.md](how-people-learn.md). The facts about the engine are in
> [engine-notes.md](engine-notes.md).
> Audience: whoever writes the chapters. Answers and spoilers are included.
> **The course is written:** [start here](../tutorials/course/README.md). Where it departs from this design, [the next section](#where-the-written-course-departs-from-this-design) says so and why.
> The rest of the page is the original design.

## Where the written course departs from this design

The files in [`code`](../tutorials/course/code) came after this design, and their order became the backbone of the course.

| Written chapter                 | Chapter of this design | What changed, and why                                                                                                        |
| ------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 0. Grammars                     | none                   | New. A reader without parsing theory needs the words, and a grammar has to be played by hand once                            |
| 1. A list of successes          | 1 and 2                | Merged. First-match choice is shown as the failure, and never becomes an engine of its own                                   |
| 2. Recursion                    | 6 and half of 7        | Earlier. The crash is seen in the simplest engine, and motivates chapters 3 to 5                                             |
| 3. One token at a time          | 3 and 4                | New step: a parser as `{ values, reads }`. Streaming and continuations are now two ideas in two chapters                     |
| 4. Continuations                | 3 and 4                | The failure is repeated work in nested `bind`s, which can be counted. Undo moved to chapter 3                                |
| 5, 6, 7                         | 7, 8, 9                | As designed, but chapter 7 first calls chapter 6's `fix` once per visitor. The scopes of v1.0.1 come after that              |
| 7b. Errors                      | 5                      | Later, as an interlude. Errors aren't needed for the algorithm, but the state must have the library's shape before chapter 8 |
| 8. The next branch              | 10                     | No trampoline of closures. `morphism` alone makes things worse, and chapter 9 cures it                                       |
| 9. Functions into data          | 11                     | Also has the loop. It quotes every line of v1.0.1                                                                            |
| 10. Shared entries, 11. Packing | none                   | New. The library changed after this design. So did `A → A A a \| ε`, which now works                                         |
| 12. A real parser               | 12                     | The driver, labels and a calculator                                                                                          |
| 13. Reading it as LR            | 12                     | A chapter of its own, with a tool that prints items                                                                          |
| 14. Open problems               | none                   | New: what is still slow or unsafe, and what is not new about the library                                                     |

Other departures:

- **Rule 7, one drawing.** Every chapter has a trace table, but the columns differ more than planned. Position 0 needs an event table (chapters 5 to 7), and the loop needs a table of turns (chapters 9 and 10).
- **One picture was added:** an office with cards, desks and sign-up sheets. Its limits are stated where they matter.
- **Rule 6** is enforced by [`check-prose.mjs`](../tutorials/course/code/check-prose.mjs). It runs every snippet, compares the output, checks that quoted code is in the file, and that all lines of both engines are quoted.
- **An interactive page was added**, [the machine](../tutorials/course/machine/index.html), after reading [_Learnable Programming_](how-people-learn.md#bret-victor-learnable-programming). It keeps rule 3 (predict, then run), and shows rule 7's one drawing with real data.
- **The checkpoint** (same trace as v1.0.1 on random grammars) is in `check.mjs`: chapters 7b, 8 and 9 agree on the whole history, and the other neighbours on the results.
- **No real reader has tried it.** The [open questions](#open-questions) still stand.

**The learner** is comfortable with JavaScript closures, recursion and arrays. We assume no parsing theory, no continuations and no monads.

**The promise.** By the end they have rebuilt `src/parsers.js` as it is at v1.0.1, and can say what each `case` is for and what would break
without it.

**The spine.** Every chapter breaks the engine from the chapter before. The failures marked "verified" below were run on prototypes
(Node 22). See [what was verified](#what-was-verified).

## Rules

1. **Failure first.** No mechanism appears before the learner has run code that fails without it. If you cannot find the failure, question the
   mechanism, or say plainly that it is there for another reason.
2. **One new idea per chapter.** A second new idea means a second chapter.
3. **Predict, then run.** Every important run has a written prediction before it. The answer is hidden until after the run.
4. **Invent or be shown, by difficulty.** Few interacting parts: let them attempt a fix first (10 minutes at most). Many interacting parts:
   show the failure, then a worked trace, then practise. Each chapter below is marked **invent** or **shown**.
5. **Teach by contrast.** Put the fix beside the failed attempt and show the smallest difference. Give a diff, not a new listing.
6. **It always runs.** Every chapter ends with a working engine and passing checks. Every listing in the text is executed by a test.
7. **One notional machine, one drawing.** Use the same trace table throughout. Add a column only when the machine gains a part.
8. **Tiny inputs.** One grammar per chapter, and traces of three tokens or fewer. `n+n+n` is the recurring example.
9. **Recall.** Each chapter opens with three questions answered from memory: one on the last chapter, two on older ones.
10. **Fade the support.** Full worked traces early, half-filled ones in the middle, blank ones at the end.
11. **Reasons yes, lectures no.** A chapter may explain how the new idea repairs the failure. Theory, history and papers are linked at the
    end.
12. **Name things late.** Use the idea first, then give its name: "what to do next" before "continuation", "turn functions into data" before
    "defunctionalization".
13. **Bugs belong to the engine, not the reader.** Write "the engine loses a parse here", not "you made a mistake".
14. **Be honest about seams.** Where the real library has a limit, show it.

## Chapter template

```markdown
# N. Title: the question this chapter answers

**You have:** the engine so far, in one line. **You will build:** one thing. **You will be able to:** one observable skill.

## Remember (from memory, 3 questions)

## Break it (run the failing input)

- Predict first, in writing. Then run it. Then say in one sentence why it failed.

## Try it (invent chapters only, 10 minutes, with a hint ladder)

## The idea (one idea, as a diff against the broken version)

## Watch it work (trace table, filled in together)

## Your turn (trace by hand, then check with the stepper)

## Exercises (warm-up, core, stretch)

## A trap (the likely misconception, with an input that exposes it)

## Explain it (two sentences to a colleague, in plain English)

## Go deeper (links only)
```

The trace table:

| Position     | Results here | Errors here | Reads waiting | Rules in progress | Next-branch chain |
| ------------ | ------------ | ----------- | ------------- | ----------------- | ----------------- |
| _from ch. 1_ | _ch. 2_      | _ch. 5_     | _ch. 3_       | _ch. 7_           | _ch. 10_          |

## The path at a glance

| #   | Chapter                          | What breaks                                | New idea                                            | Mode   |
| --- | -------------------------------- | ------------------------------------------ | --------------------------------------------------- | ------ |
| 1   | A parser is a function           | A regex accepts `(()`                      | Small parsers, joined by `bind`                     | invent |
| 2   | More than one answer             | First match wins, and `abc` is rejected    | A list of results                                   | invent |
| 3   | What happens next                | The parser cannot pause for the next token | Pass "what happens next" as a function              | shown  |
| 4   | All branches in step             | One pause is not enough for two branches   | A shared state: `begin`, `next`                     | invent |
| 5   | What went wrong                  | Rejected input gives no reason             | Errors for one position                             | invent |
| 6   | Rules that mention themselves    | `Cannot access 'e' before initialization`  | Tie names lazily with `fix`                         | invent |
| 7   | Rules that start with themselves | `Maximum call stack size exceeded`         | Register interest; do not re-enter                  | invent |
| 8   | Rules that match nothing         | Swapping two alternatives loses parses     | Wait until all consumers are known                  | shown  |
| 9   | Whose rule is in progress?       | A parse inside a parse corrupts both       | A fresh scope for each entry                        | shown  |
| 10  | Running out of stack             | 4,000 tokens overflow                      | "Next branch" as a function; every call a tail call | shown  |
| 11  | Functions into data              | The waiting state is `[Function: head]`    | Tagged records and one loop                         | shown  |
| 12  | The library, and its edges       | The usual driver accepts `ab` for `a`      | Read it as LR; prove it matches                     | invent |

How the type of a parser grows (`k` = what happens next, `s` = state, `m` = next branch):

```
1      (text, i)    → { value, i } | null
2      (text, i)    → [{ value, i }, ...]
3      (k)          → a value, or a waiting read
4–9    (k, s)       → s
10     (k, s, m)    → s          -- every call is a tail call
11–12  { case, ... }             -- interpreted by apply
```

## The chapters

### 1. A parser is a function

- **What breaks.** The learner's tool for text is a regex. Balanced brackets defeat `/^\(*\)*$/`: it accepts `(()`. _Verified._
- **One new idea.** A parser is a function from a position to a value and a new position. Parsers combine.
- **Build and run.** `pure`, `bind`, a one-character `char`, `or`, and `map` written with `bind`. Parse `(a)`.
- **Predict.** What does `bind(char("a"), () => char("b"))` return on `"ac"`: `null`, or the position after `a`?
- **Trace.** `map(f, char("a"), char("b"))` on `"ab"`: list each call with its position.
- **Exercises.** _Warm-up:_ write `digit`. _Core:_ write `map` for any number of parsers, using only `pure` and `bind`. _Stretch:_ use `bind` to
  parse a digit _n_ and then exactly _n_ letters. Could a regex do that?
- **Misconception.** "`bind` is just `then`, or concatenation." Its second argument sees the _value_ and chooses the next parser. The stretch
  exercise exposes this.

### 2. More than one answer

- **What breaks.** With first-match `or`, (`a` or `ab`) followed by `c` rejects `abc`. Swapping the alternatives accepts it. _Verified._
  Order should not decide what a grammar means.
- **One new idea.** Return every result, as a list. An empty list means failure.
- **Build and run.** Change `or` to `alt`, and make `bind` use `flatMap`.
- **Predict.** A pair is (`a` or `aa`) followed by (`a` or `aa`). How many results use up all of `aaa`? _(Two.)_
- **Trace.** The `abc` example: draw the tree of branches and cross out the dead ones.
- **Exercises.** _Warm-up:_ an `alt` of three. _Core:_ write `end`, which succeeds only at the end of the text. _Stretch:_ count token reads for
  _n_ nested choices whose two branches both start with `a`. In our probe n = 5, 10, 15 gave 94, 3,070 and 98,302 reads.
- **Misconception.** "A list of results means ambiguity is solved." It is only _reported_.

### 3. What happens next

- **What breaks.** Tokens arrive one at a time, as from a network or a keyboard. The parser is deep inside `bind` when the text runs out,
  and what remains to be done lives on the JavaScript call stack, where we cannot hold it. A generator can pause, but each pause can be
  resumed only once: resuming the same point with `b` and then with `c` gives a finished generator the second time. _Verified._ Two branches, or an
  editor's undo, need to resume the same point more than once.
- **One new idea.** Pass in the rest of the work as a function, `k`. To pause, return that function and stop.
- **Build and run.** `pure`, `bind` and `read` with `k`. One branch only: leave `alt` out for now. Feed `"ab"` by hand, one token at a time.
- **Predict.** After feeding `a` to `ab`, you keep the paused parser and feed it `b`, then feed the _same one_ `c`. What does each give?
- **Trace.** Expand `bind(char("a"), f)` with a given `k`, by substitution, until it stops at `read`.
- **Exercises.** _Warm-up:_ rewrite `map(f, x)` over a list with a `k`. _Core:_ pass `k` through `bind` from memory. _Stretch:_ write undo for a
  paused parser. _(It is one line: keep the old one.)_
- **Misconception.** "`k` is a callback that runs later, asynchronously." It usually runs at once. Only `read` stops.

### 4. All branches in step

- **What breaks.** Add `alt` to the chapter 3 engine. Two branches pause, but there is one return value. Whichever we keep, the other is lost.
- **One new idea.** Do not return the pause. _Record_ it in a state that every branch passes along. When all branches have stopped, feed the next
  token to everything recorded.
- **Build and run.** `state = { result, continuations }`, the outermost `k` (`cons`), and the two halves of the driver: `begin` and `next`. This is the
  **token stepper**, which the learner uses from here to the end.
- **Predict.** For (`a` or `ab`) then `c`, how many reads wait after `a`? _(Two: one for `c`, one for `b`.)_ Then rerun the chapter 2 counting
  exercise. Does each token get read again?
- **Trace.** `abc`, one table row per token.
- **Exercises.** _Warm-up:_ print the number of waiting reads per token. _Core:_ explain why `alt` runs its parsers from last to first. _(Results are
  added to the front, so they come out in source order.)_ _Stretch:_ write a driver that reads from an async iterator without touching the engine.
- **Misconception.** "Breadth-first means parallel, or without cost." It means one pass over the _tokens_. Branches still cost work, and can multiply.

### 5. What went wrong

- **What breaks.** Feed `ax` to a parser for `ab`. The result is empty and says nothing.
- **One new idea.** `fail(error)` records an error in the state _for this position_. A success at the same position replaces errors, and each token starts
  a fresh state. So the final errors are those from the furthest token reached.
- **Build and run.** `fail`, and a result that is either `{ success: true, values }` or `{ success: false, errors }`.
- **Predict.** `alt(fail("x"), pure(1))`, then `alt(pure(1), fail("x"))`. Which reports the error? _(Neither. Success wins in both orders.)_
- **Trace.** `alt(char("a"), char("b"))` on `"c"`: results, errors and waiting reads.
- **Exercises.** _Warm-up:_ put the found token in the message. _Core:_ add the position without changing the engine. _Stretch:_ design an error for input that
  ends too soon. Which reads were waiting?
- **Misconception.** "`fail` throws, and stops the parse." It ends one branch.

### 6. Rules that mention themselves

- **What breaks.** `const e = alt(char("n"), parens(e))` throws `Cannot access 'e' before initialization`. _Verified._ Wrapping `e` in a function that builds
  the grammar at once recurses for ever instead.
- **One new idea.** Give rules _names_, and look the name up only when the rule is entered.
- **Build and run.** `fix({ E: ({ E }) => ... })`, in its simplest lazy form. Nested brackets of any depth now work, so chapter 1's failure is repaired.
- **Predict.** Will `R → a | a R` work? Will `E → n | E + n`? Commit to an answer. The second one opens chapter 7.
- **Trace.** Entering `E` on `"(n)"`: where is each name looked up?
- **Exercises.** _Warm-up:_ a list in brackets. _Core:_ two rules that use each other. _Stretch:_ write `many(p)` with `fix`.
- **Misconception.** "`fix` runs the grammar until it settles." It only connects a name to its definition.

### 7. Rules that start with themselves

- **What breaks.** `E → n | E + n` gives `Maximum call stack size exceeded` before reading a token. _Verified._ This is where the model "a rule is a function
  call" fails. Slow down here.
- **One new idea.** `E` is already _in progress_ at this position. Entering it again must not run it again. It only adds one more
  **consumer**: someone else who wants to know when an `E` is found.
- **Build and run.** A list of consumers per rule. First entry: start the list and run the body. Later entries at the same position: add `k` to the list and
  stop. When an `E` is found, tell every consumer.
- **Predict.** After reading the first `n` of `n+n+n`, who is told? _(Two consumers: the outermost one, giving result `n`, and the one waiting to
  see `+`.)_
- **Trace.** `n+n+n`. The engine shows exactly one waiting read at every step, and results `n`, `(n+n)`, `((n+n)+n)` after tokens 1, 3 and 5. _Verified._
- **Exercises.** _Warm-up:_ add `-`. _Core:_ a calculator with left-associative `-`; compare it with the right-recursive form on `9-3-2`.
  _Stretch:_ find where the loop "turns" with no loop in the grammar. _(The value goes to a consumer that belongs to the same rule.)_
- **Misconception.** "The second entry returns the first one's result." There is no result yet. It leaves a request and stops.

### 8. Rules that match nothing

- **What breaks.** `X → ε | X a` accepts `aa`. Write the same grammar as `X → X a | ε` and `aa` is rejected. _Verified._ The last alternative runs first, so the empty
  value is found and delivered _before_ `X a` has registered. It never hears.
- **One new idea.** Hold back values found before the rule's body has finished. When the body is done at this position, the consumer list is complete, so deliver
  them then.
- **Build and run.** Two pieces. `rec` collects while the rule is in progress. `tie` runs when the body is finished: it fixes the consumer list, marks the rule as no longer
  in progress, and delivers what was collected. After that, `rec` passes values straight on.
- **Predict.** With the fix, how many reads wait before the first token of `aa`? _(One.)_ And is the empty string accepted? _(Yes.)_
- **Trace.** Both orders of `X`, side by side, up to the first token. Provide the first table and leave the second half-filled.
- **Exercises.** _Warm-up:_ which rules of a small JSON grammar can match nothing? _Core:_ trace `S → N S b | c` with `N → ε | x` on `cb`. This is _hidden_
  left recursion. _Stretch:_ why can values found _after_ a token never arrive too early? _(Every rule has been tied before a step returns.)_
- **Misconception.** "`tie` runs at the end of the parse." It runs once per entry, at the same position, before the next token is read.

### 9. Whose rule is in progress?

- **What breaks.** The marks from chapter 7 live in one place, shared by every parse with that grammar. Start a second parse from inside the first, for example from a
  function given to `bind`. The inner parse of `n` finds nothing, and the outer one reports `n` twice. If such a function throws, the rule stays marked as in progress and
  every later parse with that grammar fails. _Both verified, and both correct in v1.0.1._
- **One new idea.** The grammar is a _template_. Entering a rule that has not been entered in this scope makes a new scope, which shares the marks already live and adds its
  own.
- **Build and run.** `states`, with `null` meaning "never entered in this scope". Compare with `continuations: null`, meaning "entered before, not in progress now".
- **Predict.** Two ordinary parses, one after the other, with the shared version. Do they interfere? _(No. This is why the bug is easy to miss.)_
- **Trace.** Which scopes exist when `E` enters `T` and `T` enters `E`? Draw each `states` object, with arrows to the shared entries.
- **Exercises.** _Warm-up:_ reproduce the failure after a throw. _Core:_ list the three values that `states[key]` can stand for and what each one makes the engine do. _Stretch:_ would
  copying every entry, instead of sharing the live ones, still stop left recursion?
- **Misconception.** "Scopes are what make recursion or nested rules correct." In our tests, one shared scope gave the same answers on every random grammar. Scopes matter
  for parses that overlap or fail.

### 10. Running out of stack

- **What breaks.** `R → a | a R` on 4,000 letters overflows the stack. 2,000 work. The left-recursive sum is fine on 8,001 tokens. _Verified; the exact limit
  depends on the machine._ Each `R` completes the one before it, in a chain as long as the input.
- **One new idea.** `alt` still _calls_ a branch and waits for it. Make "what to do after this branch" a function too: `m`. Now every call is the last thing its
  caller does.
- **Build and run.** Thread `m` through every combinator. Then predict and run: **it still overflows**, because JavaScript engines such as Node do not reuse the stack
  frame. Return each call as a function and run them in a loop (a trampoline). Now 8,000 letters work. _Verified._
- **Predict.** After adding `m` alone, will 4,000 letters work?
- **Trace.** `alt(p, q)` with `m`: write out the chain `q`, then `p`, then `m`, and say which runs first.
- **Exercises.** _Warm-up:_ mark every call in the chapter 9 engine that is _not_ a tail call. _Core:_ convert `alt` alone. _Stretch:_ time right recursion on 1,000, 2,000, 4,000 and
  8,000 letters. The stack is safe; is the time linear? _(No. It is quadratic.)_
- **Misconception.** "Tail calls alone save the stack." Only with a language or a loop that takes advantage of them.

### 11. Functions into data

- **What breaks.** Print what the parser is waiting for: `{ head: [Function: head], tail: null }`. _Verified._ The whole state of the parse is there and we cannot see it. We
  also create a function for every step. (Measure before claiming that records are faster. The author's brief says he defunctionalized to optimize, and
  this course has not benchmarked it.)
- **One new idea.** Every function the engine creates comes from one of a few places in the source. Replace each with a record: a tag for _which place_, and fields
  for _what it captured_. One loop, `apply`, does what the functions did.
- **Build and run.** Convert one function at a time and keep the tests green. Order: `pure`, `bind` with `compose`, `alt` with `run`, `fail`, `read`, `cons` and `identity`,
  `concat` with `resume`, then `fix` with `rec` and `tie`.
- **Predict.** Before converting: how many cases will `apply` need? _(Thirteen in the `switch`, plus `identity`, which ends the loop.)_
- **Trace.** `pure(1)` from `begin` to `identity`: write `closure` and `inputs` at each turn of the loop.
- **Exercises.** _Warm-up:_ defunctionalize `filter` with two predicates. _Core:_ convert `alt` and `run`. _Stretch:_ write a printer that shows which rules are waiting.
- **Misconception.** "This is a new algorithm." It is chapter 10's program in another form. Every case can be matched to one function.

### 12. The library, and its edges

- **What breaks.** The usual `parse` loop stops when no reads are waiting, and so accepts `ab` for the grammar `a`. The engine is right. The driver ignores the rest of the input.
- **One new idea.** What you built is an LR parser whose table is never written down. Waiting reads are items; feeding a token is a shift; telling consumers is a reduce followed by a
  goto. Use the table in [engine-notes.md](engine-notes.md).
- **Build and run.** Fix the driver. Compare your engine with `src/parsers.js` on random grammars. Then read the real file from top to bottom.
- **Predict.** For each grammar, does the engine finish? `S → S a | ε` _(yes)_, `S → S | a` _(no, cyclic)_, `S → S S a | ε` _(no; see below)_.
- **Trace.** `n+n` in LR terms: name each step as shift or reduce.
- **Exercises.** _Warm-up:_ name the chapter that each `case` came from. _Core:_ build JSON or a full calculator. _Stretch:_ `X → Y | Y op X`, nested _d_ levels deep, has 2^d waiting reads.
  Why does the consumer list not help? _(It merges only while a rule is in progress, and the two entries come one after the other.)_
- **Misconception.** "Any context-free grammar works." Cyclic grammars do not, and neither do some that are not cyclic.

## The checkpoint: does it match v1.0.1?

Chapter 12 must not end on "it looks similar". The learner's engine passes when:

1. It exports the same nine names: `pure`, `bind`, `map`, `alt`, `fail`, `read`, `fix`, `begin`, `next`.
2. On random grammars, its **whole trace** is the same as v1.0.1: values and errors, in order, and the number of waiting reads, at every token. Comparing only final results
   would miss ordering mistakes.
3. The learner's file has the same `case` names as v1.0.1 (thirteen and `identity`). A learner may choose other names, if they can give the mapping.

Leave out cyclic grammars and give each run a step budget, because some other grammars do not finish either.

## A finding for the engine notes

[engine-notes.md](engine-notes.md) says that _cyclic_ grammars diverge. While testing this course we found **non-cyclic** grammars that diverge too. The smallest we have is

```
A → A A a | ε        entered more than 1,000 times before the first token
A → A a   | ε        fine: the body runs once
A → A A a | b        fine: the body runs once
```

The reason, from reading the code: the empty value is delivered after `tie` has marked `A` as no longer in progress. The consumer in `A A a` takes it and enters the
_second_ `A` at the same position, which counts as a new entry. Its body finds another empty value, and so on. It needs a rule that can match nothing and that enters
itself again at the same position after an empty value. Of 3,339 random grammars that passed our filter for cycles, 81 ran out of budget. We confirmed the case above by hand, but did
not examine all 81.

## What was verified

Prototypes were run on Node v22.24.0 against `src/parsers.js` at v1.0.1.

| Claim                                                                                       | Result                                                                     |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Chapters 1, 2, 3 and 6: the regex, first-match, generator and initialization failures       | Reproduced                                                                 |
| Chapter 7: left recursion overflows with a lazy `fix`, and works with consumers             | Reproduced                                                                 |
| Chapter 8: delivering at once loses `aa` for `X → X a \| ε` only                            | Reproduced. 448 of 3,339 random grammars gave traces different from v1.0.1 |
| Chapter 9: shared marks break nested parses and parses after a throw                        | Reproduced. v1.0.1 handles both                                            |
| Chapters 8 and 9: engines compared with v1.0.1 on random grammars                           | 0 differences in 3,339, in both                                            |
| Chapter 10: overflow on right recursion, still there with `m` alone, gone with a trampoline | Reproduced (fine at 1,000; overflow at 4,000; trampoline fine at 8,000)    |

The random inputs were at most four tokens long, over three rules and two letters. The chapter 10 engine was checked on two grammars only. The chapter 11 conversion was not
prototyped step by step. Not run for this page: chapters 4 and 5 as separate engines, the chapter 12 driver, and `S → S | a` (both from the engine notes).

## Reference: the chapter 9 engine

This is the target for chapters 4 to 9, and the clearest version of the algorithm. Chapter 7 is this engine with one shared scope and immediate delivery.
Chapter 8 is this engine with one shared scope.

```js
const pure = (value) => (k, s) => k(value, s);

const bind = (parser, arrow) => (k, s) =>
  parser((value, s2) => arrow(value)(k, s2), s);

const map = (morphism, ...parsers) => {
  const iterate = (values, index) =>
    index < parsers.length
      ? bind(parsers[index], (value) => iterate([...values, value], index + 1))
      : pure(morphism(...values));
  return iterate([], 0);
};

// Last alternative first, so that results come out in source order.
const alt =
  (...parsers) =>
  (k, s) =>
    parsers.reduceRight((s2, parser) => parser(k, s2), s);

const fail =
  (error) =>
  (k, { result, continuations }) => ({
    result: result.success
      ? result
      : { success: false, errors: { head: error, tail: result.errors } },
    continuations
  });

const read =
  (arrow) =>
  (k, { result, continuations }) => ({
    result,
    continuations: {
      head: (token, s) => arrow(token)(k, s),
      tail: continuations
    }
  });

// Tell every consumer, oldest first.
const concat = (list) => (value, s) =>
  list === null ? s : list.head(value, concat(list.tail)(value, s));

const enter = (entry, body, k, s) => {
  if (entry.continuations !== null) {
    entry.continuations = { head: k, tail: entry.continuations };
    return s;
  }
  entry.continuations = { head: k, tail: null };
  let consumers = null;
  let early = null;
  const rec = (value, s2) => {
    if (consumers !== null) return concat(consumers)(value, s2);
    early = { head: value, tail: early };
    return s2;
  };
  const s3 = body()(rec, s);
  // tie: the body is finished here, so the list of consumers is complete.
  consumers = entry.continuations;
  entry.continuations = null;
  const deliver = (values) =>
    values === null ? s3 : concat(consumers)(values.head, deliver(values.tail));
  return deliver(early);
};

const fix = (combinators) => {
  const scope = (states) => {
    const parsers = {};
    for (const key of Object.keys(combinators))
      parsers[key] = (k, s) => {
        const known = states[key] !== null;
        const inner = known
          ? states
          : { ...states, [key]: { continuations: null } };
        const names = known ? parsers : scope(inner);
        return enter(inner[key], () => combinators[key](names), k, s);
      };
    return parsers;
  };
  return scope(
    Object.fromEntries(Object.keys(combinators).map((key) => [key, null]))
  );
};

const empty = { result: { success: false, errors: null }, continuations: null };

const cons = (value, { result, continuations }) => ({
  result: {
    success: true,
    values: { head: value, tail: result.success ? result.values : null }
  },
  continuations
});

const begin = (parser) => parser(cons, empty);

const next = (continuations, token) => concat(continuations)(token, empty);
```

## Open questions

- Is chapter 7 one chapter or two? It holds the hardest change of model. Watch a real reader before deciding.
- Is chapter 9 too subtle to come before the stack problem? It could follow chapter 10, but then `tie` and `m` would be learned with the wrong `states`.
- Chapter 3 has the longest wait before a visible reward. Undo is there to supply one.
- Does [the machine](../tutorials/course/machine/index.html) help, or does it replace the thinking? It covers the next column, but nothing stops a reader from uncovering it without a prediction.
