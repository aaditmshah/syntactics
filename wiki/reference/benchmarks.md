# Benchmarks

How fast `syntactics` is, next to other JavaScript parsers. In short: **it is linear on ordinary grammars, but it is slow.** Its real peer is Nearley, which also accepts general context-free grammars.
Everything here was run on 2026-12-27; nothing is recalled.

## Reproduce

```sh
cd bench
npm ci --ignore-scripts
npm run check    # only checks that all the parsers agree
npm start        # about a minute
npm run growth   # about 25 seconds: grammars which are hard for this family
```

`npm start -- --only=syntactics,/absolute/path/engine.mjs` compares the engine with an experiment. `--seconds` and `--out=file.json` are the other options.
Needs Node 22.13 or later, because the types of `src/json.ts` are stripped by Node.

## Results

Milliseconds per parse. Three complete runs: the middle of the three medians, then [the lowest first quartile, the highest third quartile].

### JSON

| Contender         |                 1244 chars |              8148 chars |          64119 chars |
| ----------------- | -------------------------: | ----------------------: | -------------------: |
| syntactics        |          2.07 [1.80, 2.68] |       12.5 [11.7, 16.5] |     98.3 [65.7, 127] |
| syntactics v1.0.1 |          2.13 [1.93, 2.84] |       13.5 [12.1, 17.6] |     92.0 [69.8, 112] |
| syntactics + moo  |       0.300 [0.280, 0.390] |       2.40 [1.93, 2.79] |    17.4 [15.6, 23.4] |
| Nearley           |          1.46 [1.28, 2.08] |       9.09 [8.12, 12.9] |    67.0 [62.4, 76.1] |
| Nearley + moo     |       0.251 [0.213, 0.348] |       1.77 [1.49, 2.40] |    13.5 [12.4, 19.1] |
| Parsimmon         |       0.209 [0.194, 0.268] |       1.39 [1.29, 1.84] |    10.2 [8.68, 13.2] |
| Arcsecond         |          1.27 [1.06, 1.73] |       7.93 [6.90, 11.6] |    54.8 [51.9, 63.3] |
| Ohm               |          2.28 [1.91, 3.37] |       17.3 [14.1, 24.3] |       170 [143, 217] |
| Peggy             |    0.0532 [0.0480, 0.0772] |    0.349 [0.313, 0.515] |    2.66 [2.49, 4.08] |
| Chevrotain        |    0.0277 [0.0254, 0.0386] |    0.184 [0.162, 0.264] |    1.64 [1.27, 2.15] |
| `JSON.parse`      | 0.00215 [0.00199, 0.00301] | 0.0141 [0.0129, 0.0231] | 0.128 [0.112, 0.185] |

### Arithmetic

Left-associative `+ - * /` with precedence and parentheses, evaluated while parsing.

| Contender                     |              1024 chars |           8310 chars |         64209 chars |
| ----------------------------- | ----------------------: | -------------------: | ------------------: |
| syntactics                    |       1.32 [1.15, 1.67] |    10.1 [9.19, 13.5] |   63.9 [50.5, 90.7] |
| syntactics v1.0.1             |       1.33 [1.20, 1.69] |    10.4 [9.26, 14.0] |   61.8 [51.3, 89.6] |
| syntactics + moo              |    0.583 [0.506, 0.753] |    4.95 [4.36, 6.73] |   35.2 [32.0, 46.0] |
| Nearley                       |      1.08 [0.934, 1.46] |    8.71 [7.75, 11.9] |   62.4 [57.7, 80.2] |
| Nearley + moo                 |    0.548 [0.470, 0.718] |    4.44 [3.93, 5.77] |   33.6 [30.7, 43.6] |
| Parsimmon                     |    0.262 [0.224, 0.325] |    2.02 [1.82, 2.48] |   14.9 [13.6, 19.1] |
| Arcsecond                     |     0.928 [0.800, 1.31] |    7.14 [6.47, 10.8] |   54.1 [50.1, 68.2] |
| Ohm                           |       2.64 [2.16, 4.13] |    33.1 [24.3, 41.5] |      251 [226, 345] |
| Peggy                         | 0.0496 [0.0463, 0.0666] | 0.437 [0.390, 0.616] |   3.42 [3.12, 4.70] |
| Chevrotain                    | 0.0589 [0.0479, 0.0790] | 0.476 [0.410, 0.694] |   4.69 [3.46, 6.55] |
| handwritten recursive descent | 0.0109 [0.0104, 0.0166] | 0.111 [0.105, 0.158] | 0.930 [0.864, 1.34] |

### What can be concluded

These use ratios of medians within one run, at 8 thousand characters, over the three runs. They're steadier than the milliseconds, because noise falls on everyone.

- **Much slower than the fast ones, on JSON**: Chevrotain is 59 to 71 times faster, Peggy about 36 times, and Parsimmon about 9 times.
- **Slower than Nearley on JSON**: Nearley is about 1.4 times faster without a lexer, and about 1.3 times with one. On arithmetic, Nearley is 1.1 to 1.2 times faster without a lexer, which is close to the noise.
- **Faster than Ohm**: 1.3 to 1.4 times on JSON, and about 3 times on arithmetic.
- **A lexer matters more than the engine**: the same engine is 5 to 6 times faster on JSON with moo in front, and about 2 times on arithmetic.
- **v1.0.1 and the current engine are indistinguishable on these grammars.** The current one wins only where v1.0.1 explodes; see below.
- Every contender is close to linear here. Don't read anything into differences below about 20%.

A [verified patch](../research/performance-profile.md) makes the engine 1.5 to 2.1 times faster. It isn't applied, and it isn't in these tables.

## Hard grammars

From `npm run growth`: the median milliseconds of one run, without interleaving. Read down the growth and not across the contenders.

| Grammar                                       | Contender         |   small |  medium |  large |
| --------------------------------------------- | ----------------- | ------: | ------: | -----: |
| Left recursion `S → S a \| a`                 | _n_               |    1000 |    2000 |   4000 |
|                                               | syntactics        |   0.211 |   0.510 |  0.873 |
|                                               | syntactics v1.0.1 |   0.214 |   0.411 |  0.822 |
|                                               | Nearley           |   0.427 |   0.828 |   1.86 |
| Right recursion `S → a S \| a`                | _n_               |     500 |    1000 |   2000 |
|                                               | syntactics        |    12.1 |    44.6 |    166 |
|                                               | syntactics v1.0.1 |    11.4 |    39.3 |    166 |
|                                               | Nearley           |    11.6 |    57.0 |    160 |
| Nesting `X → Y \| Y + X`, `Y → a \| ( X )`    | _depth_           |       8 |      11 |     14 |
|                                               | syntactics        |  0.0459 |  0.0219 | 0.0209 |
|                                               | syntactics v1.0.1 |    1.48 |    42.0 |    575 |
|                                               | Nearley           | 0.00664 | 0.00929 | 0.0130 |
| Ambiguity `S → S S \| a`                      | _n_               |       7 |       9 |     11 |
|                                               | syntactics        |  0.0707 |   0.740 |   27.4 |
|                                               | syntactics v1.0.1 |   0.506 |    7.37 |    184 |
|                                               | Nearley           |  0.0372 |   0.670 |   12.0 |
| Wide JSON arrays `[0,0,…]` with `src/json.ts` | _elements_        |    1000 |    4000 | 16,000 |
|                                               | syntactics        |    4.65 |    27.2 |    736 |

- Right recursion is quadratic when every prefix is a sentence, here and in Nearley.
- v1.0.1 is exponential in the nesting depth. The current engine isn't.
- Ambiguous parses are enumerated, here and in Nearley, so both are exponential.
- **Wide arrays are quadratic**, because `src/json.ts` copies the array for every element. An earlier trial with 32,000 elements, i.e. 64 KB, took 4.3 seconds. This is the grammar's fault and not the engine's.
  The Nearley grammar copies too. It keeps every intermediate array, and it ran out of a 900 MB heap at 16,000 elements. Hence, it isn't in the table.

## Where the comparison is unfair

| Contender        | Class of grammars            | How it runs                         | Terminals                            |
| ---------------- | ---------------------------- | ----------------------------------- | ------------------------------------ |
| syntactics       | context-free, plus `bind`    | interprets; streaming               | single characters                    |
| syntactics + moo | the same                     | the same, after a lexer             | tokens from regular expressions      |
| Nearley          | context-free (Earley)        | interprets tables; streaming        | single characters                    |
| Nearley + moo    | the same                     | the same, after a lexer             | tokens from regular expressions      |
| Parsimmon        | backtracking, ordered choice | combinators                         | regular expressions, without a lexer |
| Arcsecond        | backtracking, ordered choice | combinators                         | single characters                    |
| Ohm              | PEG, plus left recursion     | interprets; memoizes; builds a tree | single characters                    |
| Peggy            | PEG                          | **generates JavaScript**            | single characters                    |
| Chevrotain       | LL(k)                        | JavaScript methods, after a lexer   | tokens from regular expressions      |
| `JSON.parse`     | only JSON                    | **native code**                     | a floor and not a rival              |

- **General parsers do more work.** `syntactics` and Nearley follow every alternative and find every parse. The others commit to the first alternative that works, and can't report an ambiguity.
- **Regular expressions are native code.** Parsimmon and the lexers match a whole string literal or number in one call. The character-level contenders run their machinery for each character.
- **Generated code** (Peggy) avoids the interpretation which is the main cost of `syntactics`. The time to generate or to analyse a grammar isn't counted for anyone.
- **The grammars aren't identical**, because the classes aren't. The general parsers use left recursion, and so does Ohm for arithmetic. The others use repetition and fold from the left. All of them accept the test inputs with the same values.
- The general parsers copy arrays and objects while building them, as `src/json.ts` does, because parses can share them. The deterministic ones don't need to.
- **Arcsecond 5's `regex` copies the whole remaining input on every call** (read in its source), which is quadratic. So its grammar reads single characters. That is kinder to it, but it isn't how most people would write it.
- **Ohm can overflow the stack.** Evaluating its left-recursive tree of 64 thousand characters sometimes exceeded Node's default stack. Hence, every contender now runs with `--stack-size=3900`.
  The tables above are from before that change, from runs in which Ohm didn't overflow. A fourth run with the flag, on a quieter machine, gave the same ranking of the libraries and nearly the same ratios
  (Chevrotain 74 times faster on JSON, Nearley 1.4 times, both at 8 thousand characters).
- Ohm builds a syntax tree first and evaluates it later. Chevrotain tracks only offsets, which is one of its fast settings.

## Method

- The JSON grammar for `syntactics` is `src/json.ts` itself, on either engine. Only the import is rewritten.
- Inputs are deterministic. JSON is a pretty-printed array of records, 38% of it white space, with escapes and non-ASCII text.
- Before any timing, every parser must return a value deeply equal to that of the floor for every input, and must reject two damaged variants of it.
- Each contender has its own process for each task, so that one parser's type feedback and garbage can't affect another. An earlier version shared one process. Only one process works at a time.
- Each cell is warmed up, and gets 7 to 60 samples of at least about 4 ms. The samples of all the cells are interleaved in a shuffled order.
- At 64 thousand characters the slow contenders get as few as 7 samples, so prefer the middle column.

**Environment**: Node 22.24.0 (V8 12.4), Intel Xeon at 2.30 GHz with 4 virtual cores, Linux. The machine was shared with other jobs (load average 2 to 4), and whole runs differ by up to about 1.5 times. That is why the ranges are wide.

**Versions**: Parsimmon 1.18.1, Arcsecond 5.0.0, Nearley 2.20.1, moo 0.5.3, Peggy 5.1.1, Chevrotain 13.7.0, Ohm 17.5.0.
