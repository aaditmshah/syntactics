import type { Parser, Parsers, ParseState } from "./parsers";
import { begin, expectations, next } from "./parsers";

interface ParseSuccess<R> {
  success: true;
  /** Every result. There's more than one if the input is ambiguous. */
  values: [R, ...R[]];
}

interface ParseFailure<E> {
  success: false;
  /**
   * - `rejected`: the token at `index` can't continue any parse.
   * - `trailing`: the input was complete before the token at `index`.
   * - `incomplete`: the input ended at `index`, but more tokens were needed.
   */
  reason: "incomplete" | "rejected" | "trailing";
  /**
   * The number of tokens which were accepted. If the input is a string then it's
   * the offset in UTF-16 code units, i.e. what `locate` and `slice` expect.
   */
  index: number;
  /** Why each alternative rejected the token. Empty unless `rejected`. */
  errors: E[];
  /** The labels of what could have come next. Empty unless `incomplete`. */
  expected: string[];
}

type ParseOutcome<E, R> = ParseFailure<E> | ParseSuccess<R>;

interface List<A> {
  head: A;
  tail: List<A> | null;
}

const toArray = <A>(list: List<A> | null): A[] => {
  const array: A[] = [];
  for (let rest = list; rest !== null; rest = rest.tail) array.push(rest.head);
  return array;
};

/**
 * The outcome if there were no more tokens. The last token starts at `previous`
 * and ends at `index`. They're both zero if there wasn't any token.
 */
const outcomeOf = <T, E, R>(
  { result, continuations }: ParseState<T, E, R>,
  previous: number,
  index: number
): ParseOutcome<E, R> => {
  if (result.success) {
    const { head, tail } = result.values;
    return { success: true, values: [head, ...toArray(tail)] };
  }
  return continuations === null
    ? {
        success: false,
        reason: "rejected",
        index: previous,
        errors: toArray(result.errors),
        expected: []
      }
    : {
        success: false,
        reason: "incomplete",
        index,
        errors: [],
        expected: expectations(continuations)
      };
};

/** The outcome if there's another token but nothing can read it. */
const outcomeOfTrailing = <T, E, R>(
  state: ParseState<T, E, R>,
  previous: number,
  index: number
): ParseOutcome<E, R> =>
  state.result.success
    ? { success: false, reason: "trailing", index, errors: [], expected: [] }
    : outcomeOf(state, previous, index);

/** The number of indices which a token occupies in the given input. */
const widthIn =
  <T>(tokens: Iterable<T>) =>
  (token: T): number =>
    // Strings are iterated by code point, but indexed by UTF-16 code unit.
    typeof tokens === "string" && typeof token === "string" ? token.length : 1;

/** Parses all the tokens. It never ignores trailing tokens. */
const parse = <T, E, R>(
  parser: Parser<T, E, R>,
  tokens: Iterable<T>
): ParseOutcome<E, R> => {
  const width = widthIn(tokens);
  let state = begin(parser);
  let previous = 0;
  let index = 0;

  for (const token of tokens) {
    if (state.continuations === null)
      return outcomeOfTrailing(state, previous, index);
    state = next(state.continuations, token);
    previous = index;
    index += width(token);
  }

  return outcomeOf(state, previous, index);
};

interface Token<A> {
  value: A;
  /** The offset of the first UTF-16 code unit of the token. */
  start: number;
  /** The offset after the last UTF-16 code unit of the token. */
  end: number;
}

type TokenizeOutcome<A> =
  | { success: false; index: number; tokens: Token<A>[] }
  | { success: true; tokens: Token<A>[] };

interface Match<A> {
  value: A;
  end: number;
}

// Runs all the rules in parallel until none of them can continue.
const longestMatch = <E, A>(
  initial: ParseState<string, E, A>["continuations"][],
  input: string,
  start: number
): Match<A> | null => {
  let threads = initial;
  let match: Match<A> | null = null;
  let matched = start;
  let index = start;

  while (index < input.length && threads.some((thread) => thread !== null)) {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- in bounds
    const char = String.fromCodePoint(input.codePointAt(index)!);
    index += char.length;
    const survivors: typeof threads = [];
    for (const thread of threads) {
      if (thread === null) continue;
      const { result, continuations } = next(thread, char);
      if (result.success && matched < index) {
        match = { value: result.values.head, end: index };
        matched = index;
      }
      survivors.push(continuations);
    }
    threads = survivors;
  }

  return match;
};

/**
 * Splits text into tokens using maximal munch, i.e. the longest match wins. When
 * several rules match the same text, the rule which comes first wins. A `null`
 * or `undefined` value, e.g. for whitespace, is matched but not returned.
 */
const tokenize = <A extends unknown[]>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rules can have different errors, which aren't used
  rules: [...Parsers<string, any, A>],
  input: string
): TokenizeOutcome<NonNullable<A[number]>> => {
  const initial = rules.map(
    (rule: Parser<string, unknown, A[number]>) => begin(rule).continuations
  );
  const tokens: Token<NonNullable<A[number]>>[] = [];
  let start = 0;

  while (start < input.length) {
    const match = longestMatch(initial, input, start);
    if (match === null) return { success: false, index: start, tokens };
    const { value, end } = match;
    if (value !== null && value !== undefined)
      tokens.push({ value, start, end });
    start = end;
  }

  return { success: true, tokens };
};

interface Position {
  /** The line number, starting from 1. */
  line: number;
  /** The column number in UTF-16 code units, starting from 1. */
  column: number;
}

/** Converts an offset into a line and a column. */
const locate = (input: string, offset: number): Position => {
  let line = 1;
  let start = 0;
  for (;;) {
    const newline = input.indexOf("\n", start);
    if (newline === -1 || newline >= offset)
      return { line, column: offset - start + 1 };
    line += 1;
    start = newline + 1;
  }
};

export type {
  ParseSuccess,
  ParseFailure,
  ParseOutcome,
  Token,
  TokenizeOutcome,
  Position
};
export { outcomeOf, outcomeOfTrailing, widthIn, parse, tokenize, locate };
