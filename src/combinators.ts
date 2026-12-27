import type { Parser } from "./parsers";
import { pure, map, alt, fail, read, fix } from "./parsers";

interface Expected<T> {
  expected: string;
  received: T;
}

interface Satisfy {
  <T, A extends T>(
    predicate: (token: T) => token is A,
    expected: string
  ): Parser<T, Expected<T>, A>;
  <T>(predicate: (token: T) => boolean, expected: string): Parser<
    T,
    Expected<T>,
    T
  >;
}

/** Accepts a token which satisfies the predicate. It understands type guards. */
const satisfy: Satisfy = <T>(
  predicate: (token: T) => boolean,
  expected: string
): Parser<T, Expected<T>, T> =>
  read(
    (received) =>
      predicate(received) ? pure(received) : fail({ expected, received }),
    expected
  );

/** Parses either the given parser or nothing. */
const optional = <T, E, A, B>(
  parser: Parser<T, E, A>,
  otherwise: B
): Parser<T, E, A | B> => alt<T, E, A | B>(pure(otherwise), parser);

/**
 * Parses zero or more items, reducing them from left to right as they're read.
 * It's left recursive. Hence, it needs constant space for the pending work. The
 * accumulator must be treated as immutable because parses can share it. The item
 * must not be optional, because nothing could be repeated for ever.
 */
const fold = <T, E, A, B>(
  parser: Parser<T, E, A>,
  initial: B,
  step: (accumulator: B, value: A) => B
): Parser<T, E, B> =>
  fix<T, E, { items: B }>({
    items: ({ items }) => alt(pure(initial), map(step, items, parser))
  }).items;

/**
 * Parses zero or more items into an array. An array is built after every item,
 * because every prefix is a result. Use `fold` for very long sequences.
 */
const many = <T, E, A>(parser: Parser<T, E, A>): Parser<T, E, A[]> =>
  fold<T, E, A, A[]>(parser, [], (items, item) => [...items, item]);

/** Parses one or more items into an array. */
const some = <T, E, A>(parser: Parser<T, E, A>): Parser<T, E, [A, ...A[]]> =>
  map((first, rest) => [first, ...rest], parser, many(parser));

/** Parses one or more items separated by a separator. */
const separatedBy1 = <T, E, A, S>(
  parser: Parser<T, E, A>,
  separator: Parser<T, E, S>
): Parser<T, E, [A, ...A[]]> =>
  fix<T, E, { items: [A, ...A[]] }>({
    items: ({ items }) =>
      alt<T, E, [A, ...A[]]>(
        map((item) => [item], parser),
        map((array, _, item) => [...array, item], items, separator, parser)
      )
  }).items;

/** Parses zero or more items separated by a separator. */
const separatedBy = <T, E, A, S>(
  parser: Parser<T, E, A>,
  separator: Parser<T, E, S>
): Parser<T, E, A[]> =>
  alt<T, E, A[]>(pure([]), separatedBy1(parser, separator));

/** Parses something between two delimiters and returns only the middle. */
const between = <T, E, L, A, R>(
  left: Parser<T, E, L>,
  parser: Parser<T, E, A>,
  right: Parser<T, E, R>
): Parser<T, E, A> => map((_1, value, _2) => value, left, parser, right);

type Binary<A> = (left: A, right: A) => A;

type Unary<A> = (operand: A) => A;

type Level<T, E, A> =
  | { type: "left" | "none" | "right"; operator: Parser<T, E, Binary<A>> }
  | { type: "postfix" | "prefix"; operator: Parser<T, E, Unary<A>> };

/**
 * Builds an expression parser from operators, the loosest level first. Every
 * level becomes one nonterminal. The grammar is ambiguous only if the operators
 * are, e.g. if the same operator is in two levels.
 */
const operators = <T, E, A>(
  atom: Parser<T, E, A>,
  levels: Level<T, E, A>[]
): Parser<T, E, A> => {
  const infix = (left: A, operator: Binary<A>, right: A) =>
    operator(left, right);

  const extend = (
    level: Level<T, E, A>,
    operand: Parser<T, E, A>,
    expression: Parser<T, E, A>
  ): Parser<T, E, A> => {
    if (level.type === "prefix")
      return map((operator, x) => operator(x), level.operator, expression);
    if (level.type === "postfix")
      return map((x, operator) => operator(x), expression, level.operator);
    return map(
      infix,
      level.type === "left" ? expression : operand,
      level.operator,
      level.type === "right" ? expression : operand
    );
  };

  // The operand is also a nonterminal, so that both its uses are shared.
  let tighter = atom;
  for (const level of [...levels].reverse()) {
    const atomic = tighter;
    tighter = fix<T, E, { operand: A; expression: A }>({
      operand: () => atomic,
      expression: ({ operand, expression }) =>
        alt(operand, extend(level, operand, expression))
    }).expression;
  }
  return tighter;
};

/** Accepts exactly the given text, one code point at a time. */
const text = <A extends string>(
  expected: A
): Parser<string, Expected<string>, A> => {
  const chars = [...expected];
  const label = JSON.stringify(expected);
  const loop = (index: number): Parser<string, Expected<string>, A> =>
    index === chars.length
      ? pure(expected)
      : read(
          (received) =>
            received === chars[index]
              ? loop(index + 1)
              : fail({ expected: label, received }),
          label
        );
  return loop(0);
};

/** Accepts any one of the given characters. */
const oneOf = (
  characters: string
): Parser<string, Expected<string>, string> => {
  const set = new Set(characters);
  return satisfy(
    (char) => set.has(char),
    `one of ${JSON.stringify(characters)}`
  );
};

/** Accepts any character except the given characters. */
const noneOf = (
  characters: string
): Parser<string, Expected<string>, string> => {
  const set = new Set(characters);
  return satisfy(
    (char) => !set.has(char),
    `none of ${JSON.stringify(characters)}`
  );
};

/** Accepts a character which matches a regular expression. */
const matching = (
  regex: RegExp,
  expected: string
): Parser<string, Expected<string>, string> => {
  // A global or sticky regular expression would remember its last index.
  const stateless = new RegExp(
    regex.source,
    regex.flags.replaceAll(/[gy]/gu, "")
  );
  return satisfy((char) => stateless.test(char), expected);
};

export type { Expected, Binary, Unary, Level };
export {
  satisfy,
  optional,
  fold,
  many,
  some,
  separatedBy1,
  separatedBy,
  between,
  operators,
  text,
  oneOf,
  noneOf,
  matching
};
