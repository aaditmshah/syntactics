import type { Expected } from "./combinators";
import {
  optional,
  many,
  some,
  separatedBy,
  between,
  operators,
  text,
  oneOf,
  noneOf,
  matching
} from "./combinators";
import { locate, parse, tokenize } from "./driver";
import type { Parser } from "./parsers";
import { alt, map, read } from "./parsers";

const digit = matching(/\d/gu, "digit");

const digits = map((chars) => chars.join(""), some(digit));

const binary = (symbol: string) => {
  const format = (left: string, right: string) => `(${left}${symbol}${right})`;
  return map(() => format, text(symbol));
};

const unary = (format: (operand: string) => string, symbol: string) =>
  map(() => format, text(symbol));

const expression: Parser<string, Expected<string>, string> = operators(digits, [
  { type: "none", operator: binary("=") },
  { type: "left", operator: alt(binary("+"), binary("-")) },
  { type: "prefix", operator: unary((x) => `(-${x})`, "-") },
  { type: "right", operator: binary("^") },
  { type: "postfix", operator: unary((x) => `(${x}!)`, "!") }
]);

describe("parse", () => {
  it("should return every value", () => {
    expect.assertions(1);
    expect(parse(alt(text("a"), text("a")), "a")).toStrictEqual({
      success: true,
      values: ["a", "a"]
    });
  });

  it("should reject trailing tokens", () => {
    expect.assertions(1);
    expect(parse(text("a"), "ab")).toStrictEqual({
      success: false,
      reason: "trailing",
      index: 1,
      errors: [],
      expected: []
    });
  });

  it("should say which token was rejected and why", () => {
    expect.assertions(2);
    const failure = {
      success: false,
      reason: "rejected",
      index: 1,
      errors: [{ expected: '"ab"', received: "x" }],
      expected: []
    };
    expect(parse(text("ab"), "ax")).toStrictEqual(failure);
    expect(parse(text("ab"), "axb")).toStrictEqual(failure);
  });

  it("should return an index which can be used to slice a string", () => {
    expect.assertions(1);
    const input = "😀ax";
    const outcome = parse(text("😀ab"), input);
    expect(outcome).toMatchObject({ index: input.indexOf("x") });
  });

  it("should say when the input is incomplete", () => {
    expect.assertions(2);
    // An unlabelled read is still a possible continuation.
    const word = alt(
      text("ab"),
      text("ab"),
      read(() => text("c"))
    );
    expect(parse(word, "a")).toStrictEqual({
      success: false,
      reason: "incomplete",
      index: 1,
      errors: [],
      expected: ['"ab"', '"c"']
    });
    expect(parse(word, "")).toMatchObject({ expected: ['"ab"'] });
  });
});

describe("combinators", () => {
  it.each([
    ["1+2+3", "((1+2)+3)"],
    ["2^3^4", "(2^(3^4))"],
    ["--12^3!-4=5", "(((-(-(12^(3!))))-4)=5)"]
  ])("should respect precedence and associativity in %s", (input, output) => {
    expect.assertions(1);
    expect(parse(expression, input)).toStrictEqual({
      success: true,
      values: [output]
    });
  });

  it("should reject chains of non-associative operators", () => {
    expect.assertions(1);
    expect(parse(expression, "1=2=3")).toMatchObject({
      reason: "rejected",
      index: 3
    });
  });

  it("should parse lists", () => {
    expect.assertions(2);
    const list = between(
      text("["),
      separatedBy(optional(digits, null), text(",")),
      text("]")
    );
    expect(parse(list, "[1,,23]")).toStrictEqual({
      success: true,
      values: [["1", null, "23"]]
    });
    // An empty list and a list of one missing item look the same.
    expect(parse(list, "[]")).toStrictEqual({
      success: true,
      values: [[], [null]]
    });
  });
});

describe("tokenize", () => {
  const word = map(
    (first, rest) => ({ word: [first, ...rest].join("") }),
    matching(/\p{L}/u, "letter"),
    many(matching(/\p{L}/u, "letter"))
  );
  const keyword = map((name) => ({ keyword: name }), text("if"));
  const space = map(() => null, oneOf(" \n"));
  const quoted = map(
    (chars) => ({ string: chars.join("") }),
    between(text("'"), many(noneOf("'")), text("'"))
  );
  const lex = (input: string) =>
    tokenize([space, keyword, word, quoted], input);

  it("should prefer the longest match and then the first rule", () => {
    expect.assertions(1);
    expect(lex("if iffy '😀'")).toStrictEqual({
      success: true,
      tokens: [
        { value: { keyword: "if" }, start: 0, end: 2 },
        { value: { word: "iffy" }, start: 3, end: 7 },
        { value: { string: "😀" }, start: 8, end: 12 }
      ]
    });
  });

  it("should stop at the first unknown token", () => {
    expect.assertions(1);
    expect(lex("if 'x")).toStrictEqual({
      success: false,
      index: 3,
      tokens: [{ value: { keyword: "if" }, start: 0, end: 2 }]
    });
  });
});

describe("locate", () => {
  it("should convert an offset into a line and a column", () => {
    expect.assertions(3);
    expect(locate("ab\ncd", 1)).toStrictEqual({ line: 1, column: 2 });
    expect(locate("ab\ncd", 2)).toStrictEqual({ line: 1, column: 3 });
    expect(locate("ab\ncd", 4)).toStrictEqual({ line: 2, column: 2 });
  });
});
