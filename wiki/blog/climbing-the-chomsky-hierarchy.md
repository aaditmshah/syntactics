# Climbing the Chomsky hierarchy

_2026-12-27_

Every parsing tool has a sign at the door. _LL(1) grammars only. No left recursion. Conflicts will be reported._ We wanted to know what the sign on Syntactics should say. So we took a ladder of grammars, each just out of reach of the technique that handled the one before,
and climbed until something broke.

All the grammars are [in the repository](../../src/examples/grammar-classes/grammar-classes.ts), with tests which compare them with a plain definition of each language on every short input. We also wrote [a small program](../research/probes/classify-grammars.mjs) which works out the class of each
grammar, because it's embarrassingly easy to get that wrong.

## The ground floor: look before you leap

```text
S → ( S ) S | ε                 LL(1)
S → i = i | i ( )               LL(2)
```

An LL(k) parser chooses a rule at its _start_, by peeking at the next k tokens. For balanced brackets, one token is enough. To tell `a=b` from `a()` you need two.

Syntactics never peeks. It follows both rules, one token at a time, and drops the one which fails. So the number k just isn't part of the conversation.

## First floor: choose late

```text
E → E - d | d                   left recursive
S → a B b | a C c               B → a B b | x        C → a C c | x
```

In the first grammar, E starts with E, and a naive parser calls itself for ever. In the second, the first k tokens can all be `a`, and nothing in them says whether the `b`s or the `c`s will come. No amount of peeking is enough for either. Both are LR(1): the parser reads first and chooses when a rule _ends_.

That's how values flow here too, so `9-3-2` gives 4, as it should.

A favourite of ours is a grammar for grammars, without anything between the rules:

```text
a: b c  d: e  f:                LR(2), not LR(1)
```

Is `d` one more symbol of the first rule, or the name of the next one? You can't know until you see the colon after it. That takes two tokens, one more than the classic parser generators have. Here it's four lines, and it just works.

## Second floor: no k is enough

```text
S → a S a | b S b | ε           even palindromes
```

This grammar is unambiguous. But when you read `abba` from left to right, how do you know you've reached the middle? You don't, until the input ends. No LR(k) parser can do it, whatever k is, and no cleverer grammar for the same language will help.

Syntactics keeps a thread for every place which could still be the middle. That's honest work and it has an honest price: 2,000 letters complete a million rules.

## Third floor: more than one right answer

`if a if b x else y`. Whose `else` is it? The grammar allows both, so you get both. If you'd rather have one compact value than a list, put `pack` around the rule. With forty `if`s and twenty `else`s there are 137,846,528,820 readings, and they fit in one forest.

Then there's the grammar which hides its left recursion: `S → N S b | c`, where `N` can be empty. S doesn't look as if it starts with itself, until N disappears. It took down more than one parsing algorithm in its time, or so we recall. Here it's an ordinary test.

## Through the roof

Now for the languages which no context-free grammar can describe. A stack can check that the `b`s match the `a`s, but by then it's empty, and can't check the `c`s. A function can simply remember:

```ts
import type { Expected, Parser } from "syntactics";
import { bind, fail, fold, map, oneOf, parse, pure, text } from "syntactics";

type CharParser<A> = Parser<string, Expected<string>, A>;

const count = (char: string): CharParser<number> =>
  fold(text(char), 0, (n) => n + 1);

const abc = bind(count("a"), (n) =>
  map((_1, _2) => n, text("b".repeat(n)), text("c".repeat(n)))
);

parse(abc, "aaabbbccc"); // => { success: true, values: [3] }
parse(abc, "aaabbbcc").success; // => false
```

The copy language, any word followed by itself, is even shorter. Every prefix is a candidate, and each one is checked in parallel:

```ts
const word: CharParser<string> = fold(oneOf("ab"), "", (w, c) => w + c);

const copy = bind(word, text);

parse(copy, "abbabb"); // => { success: true, values: ["abb"] }
```

This isn't a toy. It's how [our XML example](../../src/examples/xml/xml.ts) insists that `<b>` is closed by `</b>`. It's how [our Python-like example](../../src/examples/indentation/indentation.ts) gets by without INDENT and DEDENT tokens: a block measures its first line, and builds the parser for the other lines from the result.

And it settles an old score with C. Does `T * x;` multiply, or declare a pointer? It depends on whether T is a type. C compilers traditionally let the parser whisper the answer back to the lexer, which is known as the _lexer hack_. In [our version](../../src/examples/c-typedef/c-typedef.ts) the lexer knows nothing. Each statement hands the known
types to the next. It even gets this right:

```c
typedef int T;
T T = (T) - 1;
```

The first `T` on the second line is a type. The second one is a new variable. So the third is that variable, and `(T) - 1` is a subtraction and not a cast.

## Wait, how high are we?

The hierarchy's next step after context-free is context-sensitive. But we didn't stop there. The function given to `bind` is ordinary code:

```ts
const isPrime = (n: number) => {
  for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
  return n > 1;
};

const primes = bind(count("a"), (n) =>
  isPrime(n) ? pure(n) : fail({ expected: "a prime", received: `${n}` })
);

parse(primes, "aaaaaaa"); // => { success: true, values: [7] }
parse(primes, "aaaaaaaa").success; // => false
```

Replace `isPrime` with any program you like. If it always finishes, then whatever it can decide, this can parse. `bind` isn't one step up the ladder. It's a lift to the top.

That's also the catch. At the top nobody can help you. No tool can check such a grammar for ambiguity, or list its rules, or promise that it ends. The best grammar is still the lowest one that does the job. `bind` is for the one rule that needs it.

## What broke

Power is only half of the sign. We expected trouble at the top. We found it on the ground floor.

- **The easiest grammar isn't the cheapest.** `S → ( S ) S | ε` is LL(1), and yet `()()()…` takes quadratic time: 2,000 characters complete 500,500 rules. Every prefix is complete, so every closing bracket tells the whole story again from the start. The
  left-recursive `S → S a | a`, which LL parsers can't touch at all, is linear.
- **Sharing goes by identity.** The engine runs a rule once per position if `fix` made it. If a function makes a new rule every time, nesting can double the work at each level. A `Map` which remembers the rules fixes it: 12,288 threads became 3.
- **The error you wrote can disappear.** "Expected an indented block" was raised one character too early, when nothing was wrong yet, and nobody ever saw it. The message has to wait for the next character.

They're all in [our list of friction](../project/friction-grammars.md), with a few lines each to reproduce them.

## So what does the sign say?

> **All context-free grammars welcome.** Left recursion is fine. Bring your ambiguity, and `pack` it. If a rule can stand for itself, you must.
>
> **Beyond that, ask for `bind`.** You're on your own up there, but the view is good.

_More: [parsing context-sensitive languages](../how-to/parse-context-sensitive-languages.md), [handling ambiguity](../how-to/handle-ambiguity.md), and [the measurements](../explanation/parsing-landscape.md)._
