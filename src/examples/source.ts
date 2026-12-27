import type { Expected } from "../combinators";
import { fold, matching, satisfy, text as literal } from "../combinators";
import type { Position, Token } from "../driver";
import { locate, parse, tokenize } from "../driver";
import type { Parser } from "../parsers";
import { alt, map } from "../parsers";

type Kind = "end" | "keyword" | "name" | "number" | "string" | "symbol";

interface Lexeme {
  kind: Kind;
  /** The decoded text, e.g. without the quotes of a string. */
  text: string;
}

/** The offsets of some syntax, e.g. a token or a node of a syntax tree. */
interface Span {
  start: number;
  end: number;
}

interface SourceToken extends Lexeme, Span {}

type CharParser<A> = Parser<string, Expected<string>, A>;

/** Whitespace and comments are `null`. */
type LexerRule = CharParser<Lexeme | null>;

type TokenParser<A> = Parser<SourceToken, Expected<SourceToken>, A>;

interface Diagnostic extends Position {
  /** What would have been accepted instead, without duplicates. */
  expected: string[];
  received: string;
  message: string;
}

type SourceOutcome<A> =
  | { success: false; error: Diagnostic }
  | { success: true; values: [A, ...A[]] };

const spanning = (first: Span, last: Span): Span => ({
  start: first.start,
  end: last.end
});

/** Accepts any token of the given kind. */
const token = (kind: Kind, expected: string): TokenParser<SourceToken> =>
  satisfy((received) => received.kind === kind, expected);

/** Accepts one symbol. Symbols with the same label are reported only once. */
const symbol = (
  name: string,
  expected = JSON.stringify(name)
): TokenParser<SourceToken> =>
  satisfy(({ kind, text }) => kind === "symbol" && text === name, expected);

/** Accepts one keyword. */
const keyword = (
  name: string,
  expected = JSON.stringify(name)
): TokenParser<SourceToken> =>
  satisfy(({ kind, text }) => kind === "keyword" && text === name, expected);

// The pieces of the lexers. Only the longest match is used, so that it doesn't
// matter that every prefix is a match too.

const append = (left: string, right: string) => left + right;

const zeroOrMore = (parser: CharParser<string>): CharParser<string> =>
  fold(parser, "", append);

const oneOrMore = (parser: CharParser<string>): CharParser<string> =>
  map(append, parser, zeroOrMore(parser));

const lexeme =
  (kind: Kind) =>
  (text: string): Lexeme => ({ kind, text });

const whitespace: LexerRule = map(
  () => null,
  oneOrMore(matching(/\s/u, "whitespace"))
);

const lineComment = (opening: string): LexerRule =>
  map(
    () => null,
    literal(opening),
    zeroOrMore(matching(/[^\n]/u, "a character"))
  );

// The body can't contain the closing delimiter. If it could then the longest
// match would extend to the end of the last comment.
const commentBody = map(
  append,
  literal("/*"),
  zeroOrMore(
    alt(
      matching(/[^*]/u, "a character"),
      map(append, oneOrMore(literal("*")), matching(/[^*/]/u, "a character"))
    )
  )
);

// Without the second alternative, the slash and the star of an unterminated
// comment would be operators. The grammars never accept this symbol.
const blockComment: LexerRule = alt<string, Expected<string>, Lexeme | null>(
  map(() => null, commentBody, oneOrMore(literal("*")), literal("/")),
  map(lexeme("symbol"), commentBody)
);

const symbols = (names: string[]): LexerRule =>
  map(lexeme("symbol"), alt(...names.map((name) => literal(name))));

const list = new Intl.ListFormat("en", { type: "disjunction" });

const diagnose = (
  input: string,
  offset: number,
  errors: Expected<unknown>[],
  received: string
): Diagnostic => {
  const expected = [...new Set(errors.map((error) => error.expected))];
  const { line, column } = locate(input, offset);
  const what = received === "" ? "end of input" : JSON.stringify(received);
  return {
    line,
    column,
    expected,
    received,
    message: `${line}:${column}: expected ${list.format(
      expected
    )}, received ${what}`
  };
};

// `tokenize` only says where the bad token starts. Hence, run the rules again to
// find the furthest character reached, e.g. a bad escape sequence in a string.
const diagnoseToken = (
  rules: LexerRule[],
  input: string,
  start: number
): Diagnostic => {
  // The empty string stands for the end of the input. No rule accepts it.
  const chars = [...input.slice(start), ""];
  let furthest = 0;
  let errors: Expected<string>[] = [];
  for (const rule of rules) {
    const outcome = parse(rule, chars);
    if (!outcome.success && outcome.index > furthest) {
      furthest = outcome.index;
      ({ errors } = outcome);
    }
  }
  if (furthest === 0) errors = [{ expected: "a token", received: "" }];
  const offset = start + chars.slice(0, furthest).join("").length;
  return diagnose(
    input,
    offset,
    errors,
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- the last one is never accepted
    chars[furthest]!
  );
};

const flatten = ({ value, start, end }: Token<Lexeme>): SourceToken => ({
  ...value,
  start,
  end
});

/**
 * Splits the text into tokens and parses them. The end of the input is a token
 * too. Hence, an incomplete input is reported in the same way as a bad token.
 */
const parseSource = <A>(
  rules: LexerRule[],
  grammar: TokenParser<A>,
  input: string
): SourceOutcome<A> => {
  const lexed = tokenize(rules, input);
  if (!lexed.success)
    return { success: false, error: diagnoseToken(rules, input, lexed.index) };

  const end: SourceToken = {
    kind: "end",
    text: "",
    start: input.length,
    end: input.length
  };
  const tokens = [...lexed.tokens.map((located) => flatten(located)), end];
  const outcome = parse(
    map((value, _end) => value, grammar, token("end", "end of input")),
    tokens
  );
  if (outcome.success) return outcome;

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- in bounds
  const { start: offset, end: limit } = tokens[outcome.index]!;
  return {
    success: false,
    error: diagnose(input, offset, outcome.errors, input.slice(offset, limit))
  };
};

export type {
  Kind,
  Lexeme,
  Span,
  SourceToken,
  CharParser,
  LexerRule,
  TokenParser,
  Diagnostic,
  SourceOutcome
};
export {
  spanning,
  token,
  symbol,
  keyword,
  append,
  zeroOrMore,
  oneOrMore,
  lexeme,
  whitespace,
  lineComment,
  blockComment,
  symbols,
  parseSource
};
