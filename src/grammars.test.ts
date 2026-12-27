import fc from "fast-check";
import { parse } from "./driver";
import type { Forest, Parser, Parsers } from "./parsers";
import { pure, map, alt, pack, fail, read, fix, begin, next } from "./parsers";

// A grammar is a list of nonterminals. A nonterminal is a list of alternatives.
// An alternative is a list of terminals (strings) and nonterminals (numbers).
type Grammar = (number | string)[][][];

type List = { head: string; tail: List } | null;

type TextParser = Parser<string, string, string>;

const sorted = (values: string[]) => values.sort((a, b) => (a < b ? -1 : 1));

const nullables = (grammar: Grammar) => {
  const result = new Set<number | string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const [index, alternatives] of grammar.entries())
      if (
        !result.has(index) &&
        alternatives.some((symbols) => symbols.every((x) => result.has(x)))
      ) {
        result.add(index);
        changed = true;
      }
  }
  return result;
};

// A grammar is cyclic if a nonterminal derives itself. Such grammars have
// infinitely many derivations. Hence, they can't be enumerated.
const isCyclic = (grammar: Grammar) => {
  const nullable = nullables(grammar);
  const units = grammar.map((alternatives) =>
    alternatives.flatMap((symbols) =>
      symbols.filter((_, index) =>
        symbols.every((x, position) => position === index || nullable.has(x))
      )
    )
  );
  return units.some((_, start) => {
    const seen = new Set<number | string>();
    const visit = (symbol: number | string): boolean =>
      typeof symbol === "number" &&
      (units[symbol] ?? []).some((unit) => {
        if (unit === start) return true;
        if (seen.has(unit)) return false;
        seen.add(unit);
        return visit(unit);
      });
    return visit(start);
  });
};

// Enumerates every derivation directly from the definition of a grammar. It
// shares no code and no ideas with the parser which it checks.
const derive = (grammar: Grammar, input: string): string[] => {
  const nullable = nullables(grammar);

  const sequence = (
    symbols: (number | string)[],
    start: number,
    end: number
  ): string[][] => {
    const [first, ...rest] = symbols;
    if (first === undefined) return start === end ? [[]] : [];
    const results: string[][] = [];
    for (let middle = start; middle <= end; middle += 1) {
      if (middle === start && !nullable.has(first)) continue;
      if (middle === end && !rest.every((symbol) => nullable.has(symbol)))
        continue;

      for (const tail of sequence(rest, middle, end))
        for (const head of symbol(first, start, middle))
          results.push([head, ...tail]);
    }
    return results;
  };

  const symbol = (
    value: number | string,
    start: number,
    end: number
  ): string[] =>
    typeof value === "string"
      ? [value].filter((text) => text === input.slice(start, end))
      : (grammar[value] ?? []).flatMap((symbols, index) =>
          sequence(symbols, start, end).map(
            (parts) => `${value}.${index}(${parts.join(",")})`
          )
        );

  return sorted(symbol(0, 0, input.length));
};

// The largest number of ways to derive the beginning of an alternative from any
// span of the input. The parser without `pack` lists all of them.
const ambiguity = (grammar: Grammar, input: string): number => {
  const nullable = nullables(grammar);
  const counts = new Map<string, number>();
  let largest = 0;

  const count = (x: number | string, start: number, end: number): number => {
    if (typeof x === "string") return x === input.slice(start, end) ? 1 : 0;
    const key = `${x},${start},${end}`;
    const known = counts.get(key);
    if (known !== undefined) return known;
    let total = 0;
    for (const symbols of grammar[x] ?? [])
      total += prefix(symbols, start, end);
    counts.set(key, total);
    return total;
  };

  const prefix = (
    symbols: (number | string)[],
    start: number,
    end: number
  ): number => {
    const [last] = symbols.slice(-1);
    if (last === undefined) return start === end ? 1 : 0;
    const rest = symbols.slice(0, -1);
    let total = 0;
    for (let middle = start; middle <= end; middle += 1) {
      if (middle === end && !nullable.has(last)) continue;
      if (middle === start && !rest.every((x) => nullable.has(x))) continue;
      total += prefix(rest, start, middle) * count(last, middle, end);
    }
    largest = Math.max(largest, total);
    return total;
  };

  for (const x of grammar.keys())
    for (let start = 0; start <= input.length; start += 1)
      for (let end = start; end <= input.length; end += 1) count(x, start, end);
  return largest;
};

const terminal = (expected: string): TextParser =>
  read((received) => (received === expected ? pure(received) : fail(expected)));

const compile = (grammar: Grammar): TextParser => {
  const combinators = grammar.map(
    (alternatives, key) => (parsers: Parsers<string, string, string[]>) =>
      alt<string, string, string>(
        ...alternatives.map((symbols, index) =>
          map<string, string, string[], string>(
            (...parts) => `${key}.${index}(${parts.join(",")})`,
            ...symbols.map((x) =>
              typeof x === "string" ? terminal(x) : (parsers[x] as TextParser)
            )
          )
        )
      )
  );
  return fix<string, string, string[]>({ ...combinators })[0] as TextParser;
};

type Packed = Forest<{ label: string; parts: (Packed | string)[] }>;

// Like `compile`, but every nonterminal packs its ambiguity.
const compilePacked = (grammar: Grammar): Parser<string, string, Packed> => {
  const combinators = grammar.map(
    (alternatives, key) => (parsers: Parsers<string, string, Packed[]>) =>
      pack(
        alt<string, string, Packed["alternatives"][number]>(
          ...alternatives.map((symbols, index) =>
            map<
              string,
              string,
              (Packed | string)[],
              Packed["alternatives"][number]
            >(
              (...parts) => ({ label: `${key}.${index}`, parts }),
              ...symbols.map(
                (x) =>
                  (typeof x === "string" ? terminal(x) : parsers[x]) as Parser<
                    string,
                    string,
                    Packed | string
                  >
              )
            )
          )
        )
      )
  );
  return fix<string, string, Packed[]>({ ...combinators })[0]!;
};

const unpack = (forest: Packed): string[] =>
  forest.alternatives.flatMap(({ label, parts }) => {
    let prefixes: string[][] = [[]];
    for (const part of parts) {
      const choices = typeof part === "string" ? [part] : unpack(part);
      prefixes = prefixes.flatMap((prefix) =>
        choices.map((choice) => [...prefix, choice])
      );
    }
    return prefixes.map((prefix) => `${label}(${prefix.join(",")})`);
  });

// Decides membership by computing the smallest set of facts of the form "this
// nonterminal derives this span". Unlike `derive`, it supports cyclic grammars.
const derivable = (grammar: Grammar, input: string): boolean => {
  const facts = new Set<string>();
  const ends = (symbols: (number | string)[], start: number) => {
    let positions = new Set([start]);
    for (const x of symbols) {
      const reached = new Set<number>();
      for (const from of positions)
        for (let to = from; to <= input.length; to += 1)
          if (
            typeof x === "string"
              ? to === from + 1 && input[from] === x
              : facts.has(`${x},${from},${to}`)
          )
            reached.add(to);
      positions = reached;
    }
    return positions;
  };
  for (let size = -1; size < facts.size; ) {
    ({ size } = facts);
    for (const [index, alternatives] of grammar.entries())
      for (const symbols of alternatives)
        for (let start = 0; start <= input.length; start += 1)
          for (const end of ends(symbols, start))
            facts.add(`${index},${start},${end}`);
  }
  return facts.has(`0,0,${input.length}`);
};

const recognize = (parser: TextParser, input: string): string[] => {
  let state = begin(parser);
  for (const token of input) {
    if (state.continuations === null) return [];
    state = next(state.continuations, token);
  }
  const results: string[] = [];
  if (state.result.success) {
    let list: List = state.result.values;
    while (list !== null) {
      results.push(list.head);
      list = list.tail;
    }
  }
  return sorted(results);
};

const anyGrammar = fc.integer({ min: 1, max: 3 }).chain((size) => {
  const symbols = fc.oneof(
    fc.constantFrom("a", "b"),
    fc.integer({ min: 0, max: size - 1 })
  );
  return fc.array(
    fc.array(fc.array(symbols, { maxLength: 3 }), {
      minLength: 1,
      maxLength: 3
    }),
    { minLength: size, maxLength: size }
  );
});

const grammars = anyGrammar.filter((grammar) => !isCyclic(grammar));

// The runs are repeatable, so that they can't fail by accident. The script
// wiki/research/probes/differential.mjs explores new grammars.
const runs = { numRuns: 2000, seed: 20_261_227 };

const inputs = fc.stringOf(fc.constantFrom("a", "b"), { maxLength: 4 });

describe("context-free grammars", () => {
  it("should find every derivation of every non-cyclic grammar", () => {
    expect.hasAssertions();
    fc.assert(
      fc.property(grammars, inputs, (grammar, input) => {
        fc.pre(ambiguity(grammar, input) <= 50);
        expect(recognize(compile(grammar), input)).toStrictEqual(
          derive(grammar, input)
        );
      }),
      runs
    );
  });

  it("should pack every derivation of every non-cyclic grammar", () => {
    expect.hasAssertions();
    fc.assert(
      fc.property(grammars, inputs, (grammar, input) => {
        fc.pre(ambiguity(grammar, input) <= 50);
        const outcome = parse(compilePacked(grammar), input);
        const forests = outcome.success ? outcome.values : [];
        expect(forests.length).toBeLessThanOrEqual(1);
        expect(
          sorted(forests.flatMap((forest) => unpack(forest)))
        ).toStrictEqual(derive(grammar, input));
      }),
      runs
    );
  });

  it("should recognize every grammar, even if cyclic, when packed", () => {
    expect.hasAssertions();
    fc.assert(
      fc.property(anyGrammar, inputs, (grammar, input) => {
        expect(parse(compilePacked(grammar), input).success).toBe(
          derivable(grammar, input)
        );
      }),
      runs
    );
  });

  it("should not loop when an empty value restarts a left recursion", () => {
    expect.assertions(1);
    const grammar = [[[], [0, 0, "x"]]];
    expect(recognize(compile(grammar), "x")).toStrictEqual([
      "0.1(0.0(),0.0(),x)"
    ]);
  });

  it("should share a nonterminal between sibling alternatives", () => {
    expect.assertions(1);
    // Without sharing there would be 2^16 continuations.
    const levels: Grammar = Array.from({ length: 16 }, (_, index) => [
      [index + 1],
      [index + 1, "+", index]
    ]);
    const { continuations } = begin(compile([...levels, [["1"]]]));
    expect(continuations?.tail).toBeNull();
  });

  it("should not corrupt a parse state when an arrow throws", () => {
    expect.assertions(2);
    let broken = false;
    const { s } = fix<string, string, { s: string; t: string }>({
      s: ({ t }) =>
        alt(
          map((_, value) => `(${value})`, terminal("("), t),
          terminal("a")
        ),
      t: ({ s }) =>
        alt(
          s,
          map(() => {
            if (broken) throw new Error("broken");
            return "";
          }, pure(null))
        )
    });
    const step = () => {
      const { continuations } = begin(s);
      const state = next(continuations!, "(");
      return state.continuations!;
    };
    const continuations = step();
    broken = true;
    expect(() => next(continuations, "(")).toThrow("broken");
    broken = false;
    expect(next(continuations, "(").result).toStrictEqual({
      success: true,
      values: { head: "(())", tail: null }
    });
  });
});
