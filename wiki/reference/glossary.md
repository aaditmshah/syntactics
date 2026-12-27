# Glossary

Every term the [course](../tutorials/course/README.md) uses, in plain words, with the chapter that introduces it. Two more are used only on our other pages. Where this project's use of a word differs from the usual one, the entry says so.

## Grammars

### Token

One unit of input. In this course a token is nearly always one character. It can be any JavaScript value, such as a whole word or a number. (Chapter 0)

### Language

A set of token sequences. "All balanced brackets" is a language: `(())` is in it, `(()` is not. (Chapter 0)

### Grammar

A finite list of rules that describes a language. (Chapter 0)

### Nonterminal

A name in a grammar that stands for something bigger than one token, such as "list" or "expression". The others are called _terminals_, and they are the tokens. In the code, every key of the object given to `fix` is a nonterminal. (Chapter 0)

### Rule

One way to replace a nonterminal: `L → L , 1` says that a list can be a list, a comma and a `1`. A nonterminal usually has several rules, separated by `|`. (Chapter 0)

### Sentence

A sequence of tokens that belongs to the language of a grammar. (Chapter 0)

### Derivation

The steps that lead from the starting nonterminal to a sentence, replacing one nonterminal at a time. (Chapter 0)

### Parse tree

A drawing of which rule produced which part of a sentence. Two derivations that differ only in the order of the steps have the same tree. (Chapter 0)

### Parsing

Finding the parse trees of a sentence, or a value computed from them, or finding that there are none. (Chapter 0)

### Ambiguous

A grammar is ambiguous if some sentence has more than one parse tree. (Chapter 0)

### Context-free

A grammar is context-free if every rule has a single nonterminal on its left. Then a rule can be used wherever its nonterminal appears, whatever stands next to it. All the grammars of chapter 0 are context-free. (Not used in the course)

### Epsilon

Written `ε`. The empty sequence: a rule `S → ε` lets `S` match nothing at all. (Chapter 0)

### Nullable

A nonterminal is nullable if it can match nothing. (Chapter 6)

### Left-recursive

A nonterminal is left-recursive if one of its rules can begin with the same nonterminal: `L → L , 1`. It can also happen through other rules, as in `A → B y` and `B → A z`. (Chapter 0)

### Right-recursive

The same, at the end: `R → 1 , R`. (Chapter 0)

### Hidden left recursion

Left recursion behind something that can match nothing. In `S → N S b`, `S` is not first, but it is if `N` matches nothing. (Chapter 6)

### Cyclic grammar

A grammar in which a nonterminal can become exactly itself, as with `S → S`. Some sentence then has infinitely many parse trees. (Chapter 11)

## Parsers

### Parser

In general, a program that parses. In chapters 1 and 2, a function from text to a list of answers. Later chapters change that shape. The library's parsers are records which its loop interprets. (Chapter 1)

### Parser combinator

A function that takes parsers and returns a bigger parser, such as `alt` or `bind`. (Chapter 1)

### Arrow

This project's name for a function that takes a value and returns a parser: the second argument of `bind`, and the argument of `read`. It has nothing to do with JavaScript's `=>`, although you will usually write it with one. (Chapter 1)

### Driver

The small loop around a parser that feeds it the tokens and looks at the final state. (Chapter 3)

### Position

A place between two tokens. Position 0 is before the first token, position 1 is after it, and so on. (Chapter 3)

### Step

Everything the engine does at one position: one call of `begin` or `next`. (Chapter 3)

### Thread

One possible way of reading the input that is still alive. No operating system threads are involved. Every thread runs in turn on the one JavaScript thread. (Chapter 3)

### Online

An online parser reads its input from left to right and does all it can with every token before it sees the next one. The engines from chapter 3 on are online. (Not used in the course)

### Breadth-first

Moving all the threads forward by one token before any thread moves forward by two. The opposite is to follow one thread to its end, and then come back for the others. (Chapter 3)

### Backtracking

Coming back to an earlier position to try another rule, and so reading the same tokens again. (Chapter 3)

### Persistent

A persistent value never changes, so old versions stay usable. A persistent parse state can be continued with one token, and then again with another. (Chapter 3)

### State

What has been found so far at one position: the results or errors, and the reads that are waiting. (Chapter 4)

### Trailing input

Tokens that are left over when the parser cannot continue, although what it read was a complete sentence. (Chapter 12)

## Continuations

### Continuation

A function that says what to do with a value once it is known. In the picture of the course it is a card. (Chapter 4)

### Continuation-passing style

Writing functions so that they do not return their value, and give it to a continuation instead. Often shortened to CPS. (Chapter 4)

### Consumer

A continuation that is on the sign-up sheet of a nonterminal and so will be given its values. (Chapter 5)

### In progress

In v1.0.1, a nonterminal is in progress while its rules are being explored at one position. Entering it again then adds a consumer and nothing more. (Chapter 5)

### Early value

A value that a nonterminal produces without reading a token, so possibly before all its consumers have arrived. (Chapter 6)

### Tie the knot

To complete something that has to refer to itself, by making it first and filling in the reference afterwards. In v1.0.1 the record `tie` does this for the list of consumers. (Chapter 6)

### Scope

In v1.0.1, a set of parsers and the desks that they know, so that two uses of one grammar do not write on each other's sheets. Not the same as a JavaScript scope. (Chapter 7)

### Linked list

A list made of pairs: `{ head, tail }`, where `tail` is another list, or `null` at the end. Adding to the front is cheap and leaves the old list as it was. (Chapter 7b)

### Cons

The old Lisp name for adding an item to the front of a linked list. In the engine, `cons` is the outermost continuation, which adds a value to the results. (Chapter 7b)

### Tail call

A call that is the last thing a function does, so that nothing is left to do after it returns. (Chapter 8)

### Next-branch continuation

A function that says what to do once this branch can do no more at this position. The engine calls it `morphism`, a word from mathematics that here means no more than "function". (Chapter 8)

### Closure

In JavaScript, a function together with the variables it captured. In LR parsing, something else: see [closure of an item set](#closure-of-an-item-set). (Chapter 9)

### Record

A plain object with a `case` field that says what kind of thing it is. (Chapter 9)

### Defunctionalization

Replacing every function that a program creates at run time by a record of what it captured, plus one function that knows what each kind of record means. (Chapter 9)

### Trampoline

A loop that performs calls one after another on behalf of a program, so that the program's own calls do not pile up on the stack. (Chapter 9)

### Entry

In today's engine, the record of a nonterminal that was entered during this step: its consumers, and its early values. (Chapter 10)

### Forest

A value that stands for all the ways of parsing the same tokens as the same thing. In the library: `{ alternatives }`. Its usual name is _shared packed parse forest_: shared, because one piece can be part of many trees, and packed, because the alternatives are kept side by side. (Chapter 11)

### Label

A short text given to `read` that says what it is waiting for, such as "a digit". (Chapter 12)

## LR parsing

### LR

A family of parsing methods that read from **L**eft to right and choose a rule only once its whole right-hand side has been read, which traces a **R**ightmost derivation backwards. (Chapter 13)

### Item

A rule with a dot in it that shows how far we are: `E → E • + T` means that we have an `E`, and need a `+` next. (Chapter 13)

### Closure of an item set

If the dot is in front of a nonterminal, that nonterminal can start here. So add all its rules, with the dot in front, and repeat until nothing is new. (Chapter 13)

### LR state

A set of items, closed in this way: everything that could be going on at one position. (Chapter 13)

### Shift

Read a token, and move the dot over it. (Chapter 13)

### Reduce

The dot is at the end of a rule, so replace what was read by the nonterminal of that rule. (Chapter 13)

### Goto

After a reduction, go back to the items that were waiting for the nonterminal, and move their dot over it. (Chapter 13)

### Lookahead

Tokens that a parser examines before it decides, without reading them yet. This library uses none. (Chapter 13)

### Recursive descent

A parser with one function per nonterminal, each of which calls the functions of the nonterminals in its rules. (Chapter 13)

### Recursive ascent

A parser with one function per LR state. Whether this library qualifies is [debatable](../explanation/parsing-landscape.md#is-it-recursive-ascent). (Chapter 13)

### Monad

A name from mathematics for a type with functions like `pure` and `bind` that obey three laws. You do not need the word for this course. A library is called _monadic_ when it offers `bind`, so that the next parser may depend on the value of the previous one. (Chapter 14)
