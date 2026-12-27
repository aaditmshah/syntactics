# 0. Which strings are allowed?

**You have:** regular expressions. **You will build:** three grammars, on paper. **You will be able to:** say what a grammar means, by deriving sentences from it by hand.

All the code of the course is in the [`code`](code) folder. Open a terminal there. Save each snippet as `try.mjs` and run `node try.mjs`.

## Break it

Here is a small task: accept balanced brackets, and nothing else. `(())` and `()()` are balanced. `(()` is not.

A JavaScript programmer reaches for a regular expression. "Some opening brackets, then some closing ones":

<!-- run -->

```js
const balanced = /^\(*\)*$/u;

for (const text of ["()", "(())", "(()", "()()"])
  console.log(text, balanced.test(text));
```

**Predict.** Before you run it, write down four answers: `true` or `false` for each line. Which ones are wrong?

<details>
<summary>What it prints</summary>

```text
() true
(()) true
(() true
()() false
```

Two of the four are wrong. `(()` was accepted, and `()()` was rejected.

</details>

You can repair `()()`. You cannot repair `(()`, however long you try with the basic operations of regular expressions: sequence, choice and repetition. To know how many closing brackets to expect, you must remember how many opening brackets you saw. That number has no limit, and those three operations have no place to keep it.

We need another way of saying which strings are allowed.

## The idea: describe a thing in terms of itself

What is a balanced string? Try to say it in words before you read on.

One answer: **it is nothing at all, or it is an opening bracket, a balanced string, a closing bracket, and another balanced string.**

The definition mentions itself, and that is where the memory comes from. In shorthand:

```
B → ε
B → ( B ) B
```

This is a [grammar](../../reference/glossary.md#grammar). Here are the words we need to talk about it:

- A [token](../../reference/glossary.md#token) is one unit of input. Here the tokens are `(` and `)`.
- `B` is a [nonterminal](../../reference/glossary.md#nonterminal): a name that stands for something bigger than a token.
- Each line is a [rule](../../reference/glossary.md#rule). The arrow means "can be replaced by".
- `ε` is the Greek letter epsilon. It means _nothing_, the empty string. So `B → ε` says that `B` may vanish.

We usually write both rules on one line, with `|` for "or": `B → ε | ( B ) B`.

## Play it by hand

A grammar is a game with one move. Start with `B`. Then, as long as a nonterminal is left, pick one and replace it by the right-hand side of one of its rules. When only tokens are left, you have a [sentence](../../reference/glossary.md#sentence). The steps that took you there are a [derivation](../../reference/glossary.md#derivation).

Here is a derivation of `()()`. We always replace the leftmost `B`.

| Draft         | Rule used for the leftmost `B` |
| ------------- | ------------------------------ |
| `B`           | `B → ( B ) B`                  |
| `( B ) B`     | `B → ε`                        |
| `( ) B`       | `B → ( B ) B`                  |
| `( ) ( B ) B` | `B → ε`                        |
| `( ) ( ) B`   | `B → ε`                        |
| `( ) ( )`     | no `B` left: a sentence        |

**Your turn.** Take a sheet of paper and derive `(())` in the same way.

<details>
<summary>Answer</summary>

| Draft           | Rule used for the leftmost `B` |
| --------------- | ------------------------------ |
| `B`             | `B → ( B ) B`                  |
| `( B ) B`       | `B → ( B ) B`                  |
| `( ( B ) B ) B` | `B → ε`                        |
| `( ( ) B ) B`   | `B → ε`                        |
| `( ( ) ) B`     | `B → ε`                        |
| `( ( ) )`       | a sentence                     |

</details>

Now try to derive `(()`. You will not manage it. Every move that writes a `(` also writes its `)`. That is how the grammar "counts".

The set of all sentences of a grammar is its [language](../../reference/glossary.md#language). The file [`00-grammar.mjs`](code/00-grammar.mjs) plays the game for you, in every possible way, up to a number of tokens. You don't need to read it. Our grammar becomes an object, and `ε` becomes an empty array:

<!-- run -->

```js
import { sentences } from "./00-grammar.mjs";

const brackets = { B: [[], ["(", "B", ")", "B"]] };

console.log(sentences(brackets, "B", 6));
```

**Predict** how many sentences there are with six tokens or fewer. The first one is the empty string.

<details>
<summary>What it prints</summary>

```text
[
  '',       '()',
  '(())',   '()()',
  '((()))', '(()())',
  '(())()', '()(())',
  '()()()'
]
```

Nine. No unbalanced string is among them.

</details>

## Two grammars for one language

Consider lists of ones: `1`, `1,1`, `1,1,1` and so on. "A list is a `1`, or…" and now there are two ways to go on:

```
L → 1 | L , 1        a list, and then one more item
R → 1 | 1 , R        an item, and then the rest of the list
```

`L` begins with itself, so it is called [left-recursive](../../reference/glossary.md#left-recursive). `R` ends with itself, so it is [right-recursive](../../reference/glossary.md#right-recursive). They have the same sentences:

<!-- run -->

```js
import { sentences } from "./00-grammar.mjs";

const left = { L: [["1"], ["L", ",", "1"]] };
const right = { R: [["1"], ["1", ",", "R"]] };

console.log(sentences(left, "L", 5));
console.log(sentences(right, "R", 5));
```

```text
[ '1', '1,1', '1,1,1' ]
[ '1', '1,1', '1,1,1' ]
```

But they don't see the _same thing_ in a sentence. Draw what each nonterminal turned into. This drawing is a [parse tree](../../reference/glossary.md#parse-tree). Here is `1,1,1`, seen by each grammar:

```
        L                         R
      / | \                     / | \
     L  ,  1                   1  ,  R
   / | \                           / | \
  L  ,  1                         1  ,  R
  |                                     |
  1                                     1

  ((1,1),1)                    (1,(1,1))
```

Why care? Put a minus sign where the comma is. `9-3-2` should be `(9-3)-2`, which is 4. The other shape, `9-(3-2)`, is 8. **The shape is the meaning.** So [parsing](../../reference/glossary.md#parsing) is more than saying yes or no. It is finding the tree. And for subtraction, the tree we want comes from the left-recursive grammar. Remember that. It is the reason why the middle of this course exists.

Some grammars see _several_ things in one sentence:

```
S → 1 | S , S
```

Now `1,1,1` has both of the trees above. A grammar like that is called [ambiguous](../../reference/glossary.md#ambiguous).

## Exercises

**Warm-up.** Which of these can be derived from `S → a | ( S )`? `a`, `((a))`, `()`, `(a)(a)`.

<details>
<summary>Solution</summary>

`a` and `((a))`. This grammar has no way to make `()`, because `S` cannot vanish. And it has only one `S` at a time, so it cannot put two things side by side.

</details>

**Core.** Write a grammar for strings with some `a`s followed by the _same number_ of `b`s: the empty string, `ab`, `aabb`, and so on. Check it with `sentences`.

<details>
<summary>Solution</summary>

`S → ε | a S b`. Every move writes one `a` and one `b`.

<!-- run -->

```js
import { sentences } from "./00-grammar.mjs";

console.log(sentences({ S: [[], ["a", "S", "b"]] }, "S", 6));
```

```text
[ '', 'ab', 'aabb', 'aaabbb' ]
```

</details>

**Core.** Write a grammar for palindromes made of `a` and `b`: strings that read the same backwards, such as `abba` and `aba`.

<details>
<summary>Solution</summary>

`P → ε | a | b | a P a | b P b`.

<!-- run -->

```js
import { sentences } from "./00-grammar.mjs";

const rules = [[], ["a"], ["b"], ["a", "P", "a"], ["b", "P", "b"]];

console.log(sentences({ P: rules }, "P", 3));
```

```text
[
  '',    'a',   'b',
  'aa',  'bb',  'aaa',
  'aba', 'bab', 'bbb'
]
```

</details>

**Stretch.** `S → 1 | S , S` has two trees for `1,1,1`. How many does it have for `1,1,1,1`? Draw them. Hint: which comma is the top of the tree?

<details>
<summary>Solution</summary>

Five. If the first comma is at the top, the right side is `1,1,1`, which has two trees. If the last comma is at the top, the left side has two. If the middle one is, both sides are `1,1`, with one tree each. 2 + 1 + 2 = 5. In [chapter 5](05-left-recursion.md) a program will list all five, and in [chapter 13](13-open-problems.md) you will see how fast the number grows.

</details>

## A trap

"A grammar is a program that I run from top to bottom." It is not. A grammar says which strings are allowed, and what shape they have. It doesn't say in which order to try the rules, or how to find a derivation for a given string. When you derived `(())`, _you_ chose the right rules, because you knew where you wanted to go.

## Explain it

In two sentences, to a colleague: why can a grammar describe balanced brackets when the regular expression could not?

## What breaks next

We know what we want, and we have no program that does it. A program has to choose the rules without knowing where they lead. In [chapter 1](01-list-of-successes.md) we write one that chooses badly, and then one that doesn't have to choose.
