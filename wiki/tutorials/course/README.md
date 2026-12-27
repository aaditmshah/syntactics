# Build a parser library from nothing

This course starts with ten lines of JavaScript that read a text. It ends with the complete source code of [`syntactics`](../../../src/parsers.js), a parser library that handles grammars on which most hand-written parsers run for ever. In between, you write it yourself, one failure at a time.

## Who it is for

You write JavaScript, and you are at ease with functions that return functions, with `map` and `reduce`, and with recursion.

You need **no** parsing theory, no category theory, and no knowledge of other parser libraries. Every term is explained when it first appears, and again in the [glossary](../../reference/glossary.md).

## What you will have at the end

- A working parser library, and an explanation for **every line** of it. The course quotes the whole engine, and a program checks that no line is missing.
- A calculator with good error messages, and an editor that parses only what has changed.
- A few ideas that are useful far away from parsing: continuations, tail calls, turning functions into data, and values that never change.
- An honest view of what the library can't do.

## How it works

Every chapter begins with something that **breaks on your machine**. Then there is one new idea that repairs it. At the end, something else breaks, and that is the next chapter.

You will meet the same steps every time:

- **From memory.** Three questions about earlier chapters. Answer them without looking back. It feels slow, and it is the part that makes things stick.
- **Predict.** Before you run a program, write down what it will print. One word is enough. If you were wrong, you have found something to learn.
- **Trace it.** You play the machine with pencil and paper. The answer is folded away. Don't open it too early.
- **Exercises.** _Warm-up_ checks that you were awake. _Core_ is worth doing. _Stretch_ is for fun.
- **A trap.** A mistake that many people make at this point, or that we made.

If you are stuck for more than ten minutes, open the solution, read it, close it, and write it again yourself.

## Getting started

You need [Node.js](https://nodejs.org/), version 22 or later, and a copy of this repository. There is nothing to install.

```
cd wiki/tutorials/course/code
node check.mjs
```

This runs every claim that the course makes, including every snippet on these pages. It takes about ten seconds, and should print only lines that begin with `ok`. (Node may add a warning about a "module type". You can ignore it.)

Then work in this folder:

- Save each snippet as `try.mjs`, and run `node try.mjs`.
- Write your own version of the engine in `my-01.mjs`, `my-02.mjs`, and so on. Git ignores these files.
- To test your version, change the import in a snippet of that chapter: `./my-05.mjs` in place of `./05-left-recursion.mjs`.

From chapter 7b on, snippets use three small helpers: `complete` adds `char` and `parse` to an engine, `watch` prints every state, and `array` turns a linked list into an array. They are in [`helpers.mjs`](code/helpers.mjs).

**See it move.** Open [`machine/index.html`](machine/index.html) from your copy of the repository in a browser. It runs the real engine on any small grammar, and shows every desk and every sheet. It uses the pictures of chapter 5, so come back to it then.

## The map

| Chapter                                             | What breaks                                          | The idea                                          |
| --------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| [0. Grammars](00-grammars.md)                       | A regular expression accepts `(()`                   | Describe a thing in terms of itself               |
| [1. A list of successes](01-list-of-successes.md)   | The first answer is the wrong one                    | Return every answer                               |
| [2. Recursion](02-recursion.md)                     | A rule can't mention itself                          | Look names up late. Left recursion still crashes  |
| [3. One token at a time](03-one-token-at-a-time.md) | Every key starts the work again                      | The parser waits, and is fed                      |
| [4. Continuations](04-continuations.md)             | Values climb through every `bind`, for every token   | Say in advance who gets the value                 |
| [5. Left recursion](05-left-recursion.md)           | A list that starts with a list never ends            | Don't start again. Sign up, and leave             |
| [6. Empty values](06-empty-values.md)               | The order of two rules decides if a parse is found   | Keep early values until everybody has signed      |
| [7. Scopes](07-scopes.md)                           | One exception breaks a grammar for ever              | A fresh set of sheets for each use                |
| [7b. Errors](07b-errors.md)                         | A failed parse says nothing                          | Collect the reasons for one position              |
| [8. The next branch](08-next-branch.md)             | Long input overflows the stack                       | Say in advance what comes after this branch       |
| [9. Functions into data](09-defunctionalization.md) | It still overflows, and its state can't be seen      | Records and one loop: **version 1.0.1**           |
| [10. Shared entries](10-shared-entries.md)          | Each bracket doubles the work                        | Leave the sheet out until the next token          |
| [11. Packing](11-packing.md)                        | Forty letters have 680 million million million trees | One folder for the same tokens                    |
| [12. A real parser](12-real-parser.md)              | `(1+2)*3` gives 3                                    | A parse can end in four ways: **today's library** |
| [13. Reading it as LR](13-reading-it-as-lr.md)      | The state can be printed, and tells us nothing       | A dot in a rule                                   |
| [14. Open problems](14-open-problems.md)            | Right recursion is slow, and more                    | None. This is where you come in                   |

**How to divide it.** Chapters 0 to 3 are a gentle start. Chapters 4, 5 and 6 are the heart: do them on different days, and trace everything. Chapter 9 is long, and needs two or three sittings. If you only want to _use_ the library, read chapters 0, 5 and 12.

## The picture

From chapter 3 on, we use one picture for the machine: an **office**. A loudspeaker calls out the tokens. People carry **cards** that say what to do with a value. Each kind of thing that you can look for has a **desk** with a **sign-up sheet**.

| In the office                   | In the program                                           | Chapter |
| ------------------------------- | -------------------------------------------------------- | ------- |
| The loudspeaker                 | `next`: one token for everybody who waits                | 3       |
| A card                          | a continuation                                           | 4       |
| The tray                        | the state: results, and cards that wait for a token      | 4       |
| The desk, and its sign-up sheet | a nonterminal at one position, and its list of consumers | 5       |
| The shelf                       | early values, kept until the sheet is final              | 6       |
| The floor plan                  | a grammar in which nothing has been entered yet          | 7       |
| The note                        | the next-branch continuation, `morphism`                 | 8       |
| Printed forms, and one clerk    | the records, and `apply`                                 | 9       |
| The display                     | values kept for those who come later in the same step    | 10      |
| The folder                      | a forest                                                 | 11      |

A picture is never quite right. The chapters say where this one is wrong. Most of all: a card can be copied and used again, a sheet is never used up, and there is only one worker, who does everything, one thing after the other.

## About this course

The design, and the research that it rests on, are in [course design](../../research/course-design.md) and [how people learn](../../research/how-people-learn.md). No beginner has tested it yet. If you got lost somewhere, that is a bug in the course. Please [report it](https://github.com/aaditmshah/syntactics/issues), and say in which paragraph.
