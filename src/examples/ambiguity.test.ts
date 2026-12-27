import type { Expected } from "../combinators";
import { satisfy } from "../combinators";
import type { ParseState } from "../parsers";
import { alt, begin, fix, map, next } from "../parsers";
import { program } from "./minilang/parser";
import type { SourceToken, TokenParser } from "./source";
import { script } from "./sql/parser";

/** The only name is `a`. */
const toKind = (text: string): SourceToken["kind"] => {
  if (text === "a") return "name";
  return /^\w+$/u.test(text) ? "keyword" : "symbol";
};

const lex = (input: string): SourceToken[] =>
  input
    .split(" ")
    .map((text) => ({ kind: toKind(text), text, start: 0, end: 0 }));

/**
 * Finds the ambiguous sentences among all the sentences which consist of the
 * start and up to `length` more tokens of the alphabet. States are persistent.
 * Hence, sentences share the work for their common prefixes, and a prefix which no
 * sentence has is abandoned immediately.
 */
const findAmbiguous = <A>(
  parser: TokenParser<A>,
  start: SourceToken[],
  alphabet: SourceToken[],
  length: number
) => {
  let sentences = 0;
  const ambiguous: string[] = [];

  const visit = (
    {
      result,
      continuations
    }: ParseState<SourceToken, Expected<SourceToken>, A>,
    path: string[]
  ) => {
    if (result.success) {
      sentences += 1;
      if (result.values.tail !== null) ambiguous.push(path.join(" "));
    }
    if (continuations === null) return;
    if (path.length === start.length + length) return;
    const forced = start.slice(path.length, path.length + 1);
    for (const token of forced.length === 0 ? alphabet : forced)
      visit(next(continuations, token), [...path, token.text]);
  };

  visit(begin(parser), []);
  return { sentences, ambiguous };
};

describe("example grammars", () => {
  it("should find the ambiguity of the dangling else", () => {
    expect.assertions(1);
    const word = (text: string) =>
      satisfy((token: SourceToken) => token.text === text, text);
    const { statement } = fix<
      SourceToken,
      Expected<SourceToken>,
      { statement: null }
    >({
      statement: (self) =>
        alt(
          map(() => null, word("a")),
          map(() => null, word("if"), self.statement),
          map(
            () => null,
            word("if"),
            self.statement,
            word("else"),
            self.statement
          )
        )
    });
    const alphabet = lex("a if else");
    expect(findAmbiguous(statement, [], alphabet, 5).ambiguous).toStrictEqual([
      "if if a else a"
    ]);
  });

  it.each([
    ["{", "a { } ( ) ;", 7],
    ["a", "a { } ( ) => ;", 7],
    ["{", "a { } ( ) function ;", 7],
    ["if ( a ) if ( a )", "a ; else if ( )", 9],
    ["a", "a = ? : - ** [ ] ;", 6]
  ])(
    "should parse every short program of %s and %s in one way",
    (start, words, length) => {
      expect.assertions(2);
      const report = findAmbiguous(program, lex(start), lex(words), length);
      expect(report.ambiguous).toStrictEqual([]);
      expect(report.sentences).toBeGreaterThan(20);
    }
  );

  it.each([
    ["SELECT", "a ( ) IN SELECT", 8],
    ["(", "a ( ) SELECT UNION LIMIT", 8],
    ["SELECT a FROM", "a ( ) SELECT JOIN CROSS ON", 8],
    ["SELECT", "a NOT BETWEEN AND LIKE IS NULL", 7],
    ["CREATE TABLE a ( a a", "a , ( ) NOT NULL DEFAULT", 6]
  ])(
    "should parse every short query of %s and %s in one way",
    (start, words, length) => {
      expect.assertions(2);
      const report = findAmbiguous(script, lex(start), lex(words), length);
      expect(report.ambiguous).toStrictEqual([]);
      expect(report.sentences).toBeGreaterThan(20);
    }
  );
});
