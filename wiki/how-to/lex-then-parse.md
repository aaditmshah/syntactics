# How to split text into tokens and then parse the tokens

> Status: every example was run and typechecked on 2026-12-27. Full versions: [SQL](../../src/examples/sql/parser.ts), [a small language](../../src/examples/minilang/parser.ts).

Parse characters directly if whitespace is rare and there are no keywords. Otherwise use `tokenize` first. The grammar then never mentions whitespace or comments,
and `iffy` can't be read as `if` followed by `fy`.

## 1. Write one rule for each kind of token

A rule is a parser of characters. `tokenize` takes the **longest** match, and then the **first** rule. A rule whose value is `null` is skipped.

```ts
import type { Expected, Parser } from "syntactics";
import {
  alt,
  between,
  fold,
  many,
  map,
  matching,
  parse,
  pure,
  read,
  fail,
  text,
  tokenize
} from "syntactics";

type Chars<A> = Parser<string, Expected<string>, A>;

type Kind = "keyword" | "name" | "string" | "symbol";

interface Lexeme {
  kind: Kind;
  text: string;
}

const zeroOrMore = (parser: Chars<string>): Chars<string> =>
  fold(parser, "", (left, right) => left + right);

const lexeme =
  (kind: Kind) =>
  (value: string): Lexeme => ({ kind, text: value });
```

## 2. Decide between names and keywords after matching

Both have the same shape. So write one rule, and look the word up in a set.

```ts
const keywords = new Set(["let"]);

const word: Chars<Lexeme> = map(
  (first, rest) =>
    lexeme(keywords.has(first + rest) ? "keyword" : "name")(first + rest),
  matching(/\p{L}/u, "a name"),
  zeroOrMore(matching(/[\p{L}\p{N}]/u, "a name"))
);
```

## 3. Keep the closing delimiter out of the body

The longest match is dangerous for anything with a closing delimiter. If the body of a comment accepts any character, then one comment extends to the end of the **last**
comment, and the code between them disappears silently. Say what the body can't contain:

- a string: anything except the quote and the backslash, or an escape sequence;
- a block comment: anything except a star, or some stars followed by neither a star nor a slash.

```ts
const stars = map(
  (star, rest) => star + rest,
  text("*"),
  zeroOrMore(text("*"))
);

const comment: Chars<null> = map(
  () => null,
  text("/*"),
  zeroOrMore(
    alt<string, Expected<string>, string>(
      matching(/[^*]/u, "a character"),
      map(
        (left, right) => left + right,
        stars,
        matching(/[^*/]/u, "a character")
      )
    )
  ),
  stars,
  text("/")
);

const string: Chars<Lexeme> = map(
  lexeme("string"),
  between(
    text('"'),
    zeroOrMore(
      alt<string, Expected<string>, string>(
        matching(/[^"\\]/u, "a character"),
        map((_, char) => char, text("\\"), matching(/["\\]/u, "an escape"))
      )
    ),
    text('"')
  )
);

const space: Chars<null> = map(() => null, matching(/\s/u, "a space"));

const symbol: Chars<Lexeme> = map(
  lexeme("symbol"),
  alt<string, Expected<string>, string>(text("="), text("=="), text(";"))
);

const lex = (input: string) =>
  tokenize([space, comment, word, string, symbol], input);

const lexed = lex('/* a **/ let x = "\\"y"; /* b */');
console.log(lexed.tokens.map(({ value }) => `${value.kind} ${value.text}`));
// [ 'keyword let', 'name x', 'symbol =', 'string "y', 'symbol ;' ]
```

An unterminated `/*` isn't an error here if `/` and `*` are operators: the longest match is then the operator `/`. Add a rule for the unterminated comment which returns
a token that the grammar never accepts. [source.ts](../../src/examples/source.ts) does this.

## 4. Parse the tokens

The tokens are values like any others. Write one function which accepts a kind of token, and build the grammar from it.

```ts
type Tokens<A> = Parser<Lexeme, Expected<Lexeme>, A>;

const token = (kind: Kind, value?: string): Tokens<string> =>
  read((received) =>
    received.kind === kind && (value ?? received.text) === received.text
      ? pure(received.text)
      : fail({ expected: value ?? kind, received })
  );

const declaration = map(
  (_let, name, _equals, value, _semicolon) => ({ name, value }),
  token("keyword", "let"),
  token("name"),
  token("symbol", "="),
  token("string"),
  token("symbol", ";")
);

const outcome = parse(
  many(declaration),
  lex('let a = "1"; let b = "2";').tokens.map(({ value }) => value)
);
console.log(JSON.stringify(outcome));
// {"success":true,"values":[[{"name":"a","value":"1"},{"name":"b","value":"2"}]]}
```

Keep `start` and `end` in the tokens if you need positions in the syntax tree or in [error messages](report-errors.md).

## Words which are only sometimes keywords

Reserve as few words as possible. `FIRST` in `NULLS FIRST` can be a `name` token which the grammar compares with `"FIRST"`. All the alternatives are parsed together, so a table can
still be called `first`. Reserve a word only if a name could also stand in its place: without reserving `FROM`, `SELECT a FROM t` could give `a` the alias `FROM`.
