import { parse } from "../../driver";
import type { Parser } from "../../parsers";
import type { Keyword } from "./grammar-classes";
import {
  abc,
  brackets,
  closers,
  copy,
  countParses,
  danglingElse,
  difference,
  hidden,
  nearestElse,
  packedElse,
  palindrome,
  rules,
  statement
} from "./grammar-classes";

/** All the results. There are none if the input is rejected. */
const results = <T, E, A>(parser: Parser<T, E, A>, input: Iterable<T>): A[] => {
  const outcome = parse(parser, input);
  return outcome.success ? outcome.values : [];
};

/** The results as a set, because the order of ambiguous results isn't specified. */
const distinct = <T, E, A>(parser: Parser<T, E, A>, input: Iterable<T>) =>
  new Set(results(parser, input));

/** All the sequences of tokens up to a length, the shortest ones first. */
const sequences = <T>(alphabet: T[], length: number): T[][] => {
  const all: T[][] = [[]];
  let longest: T[][] = [[]];
  for (let size = 0; size < length; size += 1) {
    longest = longest.flatMap((init) =>
      alphabet.map((token) => [...init, token])
    );
    all.push(...longest);
  }
  return all;
};

/** The number of results of every accepted text over an alphabet. */
const census = <E, A>(
  parser: Parser<string, E, A>,
  alphabet: string,
  length: number
): [string, number][] =>
  sequences([...alphabet], length)
    .map((sequence): [string, number] => [
      sequence.join(""),
      results(parser, sequence).length
    ])
    .filter(([_, count]) => count > 0);

/** The census which an unambiguous grammar of a language must have. */
const once = (
  accepts: (input: string) => boolean,
  alphabet: string,
  length: number
): [string, number][] =>
  sequences([...alphabet], length)
    .map((sequence) => sequence.join(""))
    .filter((input) => accepts(input))
    .map((input) => [input, 1]);

const choose = (n: number, k: number): number =>
  k === 0 ? 1 : (choose(n - 1, k - 1) * n) / k;

/** Typed, because an array literal of tokens would be inferred as strings. */
const tokens = (...keywords: Keyword[]) => keywords;

const isBalanced = (input: string) => {
  let depth = 0;
  for (const char of input) {
    depth += char === "(" ? 1 : -1;
    if (depth < 0) return false;
  }
  return depth === 0;
};

const isRules = (input: string) =>
  input.startsWith("a:") && !input.includes("::");

const isPalindrome = (input: string) =>
  input.length % 2 === 0 && input === [...input].reverse().join("");

const isCopy = (input: string) =>
  input.slice(0, input.length / 2).repeat(2) === input;

/** The number of ways to give each `x` before the `c` to a `b` after it. */
const countHidden = (input: string) => {
  const [before = "", after = "", ...rest] = input.split("c");
  const isValid =
    input.includes("c") &&
    rest.length === 0 &&
    !before.includes("b") &&
    !after.includes("x") &&
    before.length <= after.length;
  return isValid ? choose(after.length, before.length) : 0;
};

describe("ll(1): brackets", () => {
  it("should accept balanced brackets", () => {
    expect.assertions(3);
    expect(results(brackets, "")).toStrictEqual([0]);
    expect(results(brackets, "()()")).toStrictEqual([1]);
    expect(results(brackets, "(()(()))()")).toStrictEqual([3]);
  });

  it("should reject unbalanced brackets", () => {
    expect.assertions(2);
    expect(parse(brackets, "(()")).toMatchObject({ reason: "incomplete" });
    expect(parse(brackets, "())")).toMatchObject({
      reason: "rejected",
      index: 2
    });
  });

  it("should agree with counting on every short text", () => {
    expect.assertions(1);
    expect(census(brackets, "()", 10)).toStrictEqual(
      once(isBalanced, "()", 10)
    );
  });
});

describe("ll(2): assignment or call", () => {
  it("should accept both rules", () => {
    expect.assertions(2);
    expect(results(statement, "a=b")).toStrictEqual([
      { type: "assignment", target: "a", value: "b" }
    ]);
    expect(results(statement, "a()")).toStrictEqual([
      { type: "call", callee: "a" }
    ]);
  });

  it("should reject everything else", () => {
    expect.assertions(1);
    expect(census(statement, "a=()", 5)).toStrictEqual([
      ["a=a", 1],
      ["a()", 1]
    ]);
  });
});

describe("left recursion: difference", () => {
  it("should associate to the left", () => {
    expect.assertions(2);
    expect(results(difference, "7")).toStrictEqual([7]);
    expect(results(difference, "9-3-2")).toStrictEqual([4]);
  });

  it("should reject missing operands and operators", () => {
    expect.assertions(1);
    expect(census(difference, "1-", 7)).toStrictEqual(
      once((input) => /^1(?:-1)*$/u.test(input), "1-", 7)
    );
  });
});

describe("lr(1) but not ll(k): two closers", () => {
  it("should decide after reading the middle", () => {
    expect.assertions(2);
    expect(results(closers, "aaaxbbb")).toStrictEqual([["b", 3]]);
    expect(results(closers, "aaaxccc")).toStrictEqual([["c", 3]]);
  });

  it("should reject different counts and mixed closers", () => {
    expect.assertions(1);
    const language = new Set(["axb", "axc", "aaxbb", "aaxcc"]);
    expect(census(closers, "abcx", 6)).toStrictEqual(
      once((input) => language.has(input), "abcx", 6)
    );
  });
});

describe("lr(2) but not lr(1): rules without separators", () => {
  it("should find where every rule ends", () => {
    expect.assertions(1);
    expect(results(rules, "a:bcb:ac:")).toStrictEqual([
      [
        { name: "a", symbols: "bc" },
        { name: "b", symbols: "a" },
        { name: "c", symbols: "" }
      ]
    ]);
  });

  it("should reject a colon without a name", () => {
    expect.assertions(1);
    expect(census(rules, "a:", 9)).toStrictEqual(once(isRules, "a:", 9));
  });
});

describe("unambiguous but not lr(k): even palindromes", () => {
  it("should return one parse", () => {
    expect.assertions(2);
    expect(results(palindrome, "abba")).toStrictEqual(["ab"]);
    expect(results(palindrome, "a".repeat(200))).toStrictEqual([
      "a".repeat(100)
    ]);
  });

  it("should reject everything else", () => {
    expect.assertions(1);
    expect(census(palindrome, "ab", 8)).toStrictEqual(
      once(isPalindrome, "ab", 8)
    );
  });
});

describe("ambiguous: dangling else", () => {
  it("should return all the parses", () => {
    expect.assertions(2);
    expect(
      distinct(danglingElse, tokens("if", "if", "other", "else", "other"))
    ).toStrictEqual(
      new Set([
        "if { if { other } else { other } }",
        "if { if { other } } else { other }"
      ])
    );
    expect(
      results(
        danglingElse,
        tokens("if", "if", "if", "other", "else", "other", "else", "other")
      )
    ).toHaveLength(3);
  });

  it("should reject an else without an if", () => {
    expect.assertions(1);
    expect(
      parse(
        danglingElse,
        tokens("if", "other", "else", "other", "else", "other")
      )
    ).toMatchObject({ reason: "trailing", index: 4 });
  });

  it("should pack all the parses into one result", () => {
    expect.assertions(1);
    const inputs = sequences(tokens("if", "else", "other"), 7);
    expect(
      inputs.map((input) =>
        results(packedElse, input).map((forest) => countParses(forest))
      )
    ).toStrictEqual(
      inputs.map((input) => {
        const { length } = results(danglingElse, input);
        return [BigInt(length)].filter((count) => count > 0n);
      })
    );
  });

  it("should count parses which can't be listed", () => {
    expect.assertions(1);
    // Any 20 of the 40 ifs can have an else, so there are 40 choose 20 parses.
    const input = [
      ...Array.from({ length: 40 }, () => tokens("if")),
      tokens("other"),
      ...Array.from({ length: 20 }, () => tokens("else", "other"))
    ].flat();
    expect(
      results(packedElse, input).map((forest) => countParses(forest))
    ).toStrictEqual([137_846_528_820n]);
  });

  it("should have an unambiguous grammar", () => {
    expect.assertions(2);
    expect(
      results(nearestElse, tokens("if", "if", "other", "else", "other"))
    ).toStrictEqual(["if { if { other } else { other } }"]);
    const inputs = sequences<"else" | "if" | "other">(
      ["if", "else", "other"],
      7
    );
    expect(
      inputs.map((input) => results(nearestElse, input).length)
    ).toStrictEqual(
      inputs.map((input) => Math.min(results(danglingElse, input).length, 1))
    );
  });
});

describe("hidden left recursion", () => {
  it("should terminate and return all the parses", () => {
    expect.assertions(2);
    expect(results(hidden, "cbb")).toStrictEqual(["((cb)b)"]);
    expect(distinct(hidden, "xcbb")).toStrictEqual(
      new Set(["((xcb)b)", "(x(cb)b)"])
    );
  });

  it("should have a parse for every choice of levels", () => {
    expect.assertions(1);
    const expected = sequences([..."bcx"], 7)
      .map((sequence) => sequence.join(""))
      .map((input): [string, number] => [input, countHidden(input)])
      .filter(([_, count]) => count > 0);
    expect(census(hidden, "bcx", 7)).toStrictEqual(expected);
  });
});

describe("context sensitive: equal counts", () => {
  it("should accept equal counts", () => {
    expect.assertions(3);
    expect(results(abc, "")).toStrictEqual([0]);
    expect(results(abc, "aabbcc")).toStrictEqual([2]);
    expect(
      results(abc, ["a", "b", "c"].map((char) => char.repeat(500)).join(""))
    ).toStrictEqual([500]);
  });

  it("should reject different counts", () => {
    expect.assertions(2);
    expect(parse(abc, "aabbc")).toMatchObject({ reason: "incomplete" });
    const language = new Set(["", "abc", "aabbcc"]);
    expect(census(abc, "abc", 7)).toStrictEqual(
      once((input) => language.has(input), "abc", 7)
    );
  });
});

describe("context sensitive: copies", () => {
  it("should accept a word and its copy", () => {
    expect.assertions(3);
    expect(results(copy, "")).toStrictEqual([""]);
    expect(results(copy, "abbabb")).toStrictEqual(["abb"]);
    expect(results(copy, "aaaa")).toStrictEqual(["aa"]);
  });

  it("should reject everything else", () => {
    expect.assertions(1);
    expect(census(copy, "ab", 8)).toStrictEqual(once(isCopy, "ab", 8));
  });
});
