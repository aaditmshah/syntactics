# How to parse context-sensitive languages with `bind`

Use `bind` when what you've already parsed decides what may come next: a length before its data, a closing tag which repeats a name, a name which must be declared first.
If the grammar never depends on a _value_, use `map`. It's simpler.

```ts
import type { Expected, Parser } from "syntactics";
import { alt, bind, fail, fix, fold, map, noneOf, oneOf } from "syntactics";
import { parse, pure, read, satisfy, separatedBy, text } from "syntactics";

type CharParser<A> = Parser<string, Expected<string>, A>;

const concat = (left: string, right: string) => left + right;
const digits: CharParser<string> = fold(oneOf("0123456789"), "", concat);
const word: CharParser<string> = map(
  concat,
  oneOf("abcdefghijklmnopqrstuvwxyz"),
  fold(oneOf("abcdefghijklmnopqrstuvwxyz"), "", concat)
);
```

## Repeat something a number of times which you've just read

Return a parser which is built from the number. Here, `3:abc` is a string with its length in front.

```ts
const take = (count: number, taken = ""): CharParser<string> =>
  count === 0
    ? pure(taken)
    : bind(noneOf(""), (char) => take(count - 1, taken + char));

const sized = bind(
  map((count, _) => Number(count), digits, text(":")),
  (count) => take(count)
);

parse(sized, "3:a:b"); // => { success: true, values: ["a:b"] }
parse(sized, "3:ab").success; // => false
```

## Match a name which you've just read

```ts
type Tag = { name: string; children: Tag[] };

const { tag } = fix<string, Expected<string>, { tag: Tag; tags: Tag[] }>({
  tag: ({ tags }) =>
    bind(
      map((_1, name, _2) => name, text("<"), word, text(">")),
      (name) =>
        map((children, _) => ({ name, children }), tags, text(`</${name}>`))
    ),
  tags: ({ tag, tags }) =>
    alt(
      pure([]),
      map((init, last) => [...init, last], tags, tag)
    )
});

parse(tag, "<a><b></b></a>").success; // => true
parse(tag, "<a><b></a></b>").success; // => false
```

## Carry a context from statement to statement

Write a function from the context to a parser. After each statement, call it again with the new context. This language has `let x;`, which declares a name, and `x;`, which uses one.

```ts
type Names = ReadonlySet<string>;

const statement = (names: Names): CharParser<Names> =>
  alt(
    map(
      (_1, name, _2) => new Set([...names, name]),
      text("let "),
      word,
      text(";")
    ),
    bind(
      map((name, _) => name, word, text(";")),
      (name) =>
        names.has(name)
          ? pure(names)
          : fail({ expected: "a declared name", received: name })
    )
  );

const program = (names: Names): CharParser<string[]> =>
  alt(pure([...names]), bind(statement(names), program));

parse(program(new Set()), "let a;a;let b;b;"); // => { success: true, values: [["a", "b"]] }
const failure = parse(program(new Set()), "let a;b;");
failure.success ? null : failure.index; // => 7
failure.success ? null : failure.errors.at(-1); // => { expected: "a declared name", received: "b" }
```

Three habits keep this fast and safe:

- **Never change a context.** Parses which run side by side share it. Make a new one.
- **Accumulate.** `program` calls itself last, with everything it knows as its argument. If you combined the results with `map` after the recursive call, every statement would leave work behind.
- **Leave a scope by using the old context.** After `}`, continue with the context from before `{`.

## Traps

### The function runs for every prefix

`digits` accepts `1`, `12` and `123`. The function you give to `bind` runs after each of them, before anyone knows which is right. So it must be cheap and have no side effects. Make the first parser end with a
delimiter, as `sized` does with `:`, and the function runs once.

### An immediate `fail` can go unreported

Errors belong to the token which was just read. Suppose that a block must be indented by at least two spaces, and that it's checked like this:

```ts
const spaces = fold(text(" "), 0, (count) => count + 1);

const early = bind(spaces, (count) =>
  count < 2
    ? fail({ expected: "two spaces", received: String(count) })
    : text("x")
);

parse(early, " x"); // => { success: false, reason: "rejected", index: 1, errors: [{ expected: "\" \"", received: "x" }], expected: [] }
```

The `fail` happened after the space. At that time another space could still come, so nothing was wrong yet. When `x` arrives, the message is gone. Fail when reading the _next_ token instead:

```ts
const late = bind(spaces, (count) =>
  count < 2
    ? read((received: string) => fail({ expected: "two spaces", received }))
    : text("x")
);

parse(late, " x"); // => { success: false, reason: "rejected", index: 1, errors: [{ expected: "\" \"", received: "x" }, { expected: "two spaces", received: "x" }], expected: [] }
```

### A new parser every time is never shared

The engine runs a nonterminal once per position, however many rules ask for it. It recognises a nonterminal by the _identity_ of the object which `fix` returned. If a function
returns a new parser for each call, then two calls with the same argument are two nonterminals, and nesting them can double the work at each level. With twelve levels we measured 12,288 threads instead of 3. So
remember the parser for each argument:

```ts
const blocks = new Map<number, CharParser<number>>();

const block = (indent: number): CharParser<number> => {
  const known = blocks.get(indent);
  if (known !== undefined) return known;
  const { self } = fix<string, Expected<string>, { self: number }>({
    self: () => map((_) => indent, text(" ".repeat(indent)), text("x"))
  });
  blocks.set(indent, self);
  return self;
};

block(4) === block(4); // => true
```

For a context which is an object, use a `WeakMap`, and return the same object when nothing has changed.

### Recursion must wait

`const list = () => alt(…, list())` calls itself for ever before any parsing starts. A call inside a function given to `bind`, `read` or `fix` waits until it's needed.

### Nobody can check the grammar for you

`bind` accepts any function, so it can describe any language which a program can decide. The price is that no tool can list the rest of the grammar in advance, and a function which never returns hangs the parser.

## Complete examples

- [XML](../../src/examples/xml/xml.ts): matching tags, and no repeated attributes.
- [Indentation](../../src/examples/indentation/indentation.ts): blocks which measure their first line.
- [The C typedef problem](../../src/examples/c-typedef/c-typedef.ts): a context which decides what `T * x;` means.
- [aⁿbⁿcⁿ and ww](../../src/examples/grammar-classes/grammar-classes.ts): the textbook languages.

See also: [how to handle ambiguity](handle-ambiguity.md).
