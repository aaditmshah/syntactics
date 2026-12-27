import type { Expected } from "../../combinators";
import { fold, oneOf, satisfy, text } from "../../combinators";
import type { Forest, Parser } from "../../parsers";
import { alt, bind, fix, map, pack, pure } from "../../parsers";

// One small grammar for each class. LL(k) and LR(k) are properties of grammars.
// A comment says so when it's about the language, i.e. about all its grammars.
// wiki/research/probes/classify-grammars.mjs checks the context-free ones, for k
// up to 4, by building the LL(k) lookahead sets and the LR(k) item sets.

type CharParser<A> = Parser<string, Expected<string>, A>;

/**
 * LL(1).
 *
 *     S → ( S ) S | ε
 *
 * One token chooses the rule: `(` for the first one, and `)` or the end of the
 * input, i.e. what can follow S, for the second one. Returns the nesting depth.
 */
const { brackets } = fix<string, Expected<string>, { brackets: number }>({
  brackets: ({ brackets }) =>
    alt(
      pure(0),
      map(
        (_1, inner, _2, rest) => Math.max(inner + 1, rest),
        text("("),
        brackets,
        text(")"),
        brackets
      )
    )
});

type Statement =
  | { type: "assignment"; target: string; value: string }
  | { type: "call"; callee: string };

const letter = oneOf("abc");

/**
 * LL(2) but not LL(1).
 *
 *     S → i = i | i ( )
 *
 * Both rules start with `i`, so one token can't choose. The second token can.
 * The language is LL(1), because we could factor out the `i`. We needn't.
 */
const statement: CharParser<Statement> = alt<
  string,
  Expected<string>,
  Statement
>(
  map(
    (target, _, value) => ({ type: "assignment", target, value }),
    letter,
    text("="),
    letter
  ),
  map((callee, _) => ({ type: "call", callee }), letter, text("()"))
);

const digit = map(Number, oneOf("0123456789"));

/**
 * Left recursive. Hence, not LL(k) for any k, but LR(1).
 *
 *     E → E - d | d
 *
 * To choose a rule at the start, an LL parser must know whether a `-` follows
 * the last `d`, which can be arbitrarily far away. An LR parser chooses after
 * reading the rule. Left recursion also gives the correct tree: 9-3-2 is 4.
 */
const { difference } = fix<string, Expected<string>, { difference: number }>({
  difference: ({ difference }) =>
    alt(
      digit,
      map((left, _, right) => left - right, difference, text("-"), digit)
    )
});

type Closer = "b" | "c";

/**
 * LR(1) but not LL(k) for any k, without left recursion.
 *
 *     S → a B b | a C c        B → a B b | x        C → a C c | x
 *
 * The language is aⁿ x bⁿ or aⁿ x cⁿ, where n ≥ 1. The first k tokens can all
 * be `a`, so no k is enough to choose between the rules of S. An LR(1) parser
 * chooses after reading `x`: it's a B if a `b` is next, and a C if a `c` is next.
 * Without that token it can't choose, so the grammar isn't LR(0).
 */
const { closers } = fix<
  string,
  Expected<string>,
  { closers: [Closer, number]; b: number; c: number }
>({
  closers: ({ b, c }) =>
    alt<string, Expected<string>, [Closer, number]>(
      map((_1, n, _2) => ["b", n + 1], text("a"), b, text("b")),
      map((_1, n, _2) => ["c", n + 1], text("a"), c, text("c"))
    ),
  b: ({ b }) =>
    alt(
      map((_) => 0, text("x")),
      map((_1, n, _2) => n + 1, text("a"), b, text("b"))
    ),
  c: ({ c }) =>
    alt(
      map((_) => 0, text("x")),
      map((_1, n, _2) => n + 1, text("a"), c, text("c"))
    )
});

interface Rule {
  name: string;
  symbols: string;
}

/**
 * LR(2) but not LR(1).
 *
 *     G → G R | R        R → i : N        N → N i | ε
 *
 * This is the notation of grammars itself, without a separator between rules. In
 * `a:bc:d` the `c` starts a new rule, but we only know it when we see the `:`
 * after it. If N is complete and `i` is next, then an LR(1) parser can't choose
 * between finishing R and reading another symbol. With two tokens it's easy: `i:`
 * means finish, and anything else means continue.
 */
const { rules } = fix<
  string,
  Expected<string>,
  { rules: Rule[]; rule: Rule; symbols: string }
>({
  rules: ({ rules, rule }) =>
    alt(
      map((first) => [first], rule),
      map((init, last) => [...init, last], rules, rule)
    ),
  rule: ({ symbols }) =>
    map(
      (name, _, right) => ({ name, symbols: right }),
      letter,
      text(":"),
      symbols
    ),
  symbols: ({ symbols }) =>
    alt(
      pure(""),
      map((init, last) => init + last, symbols, letter)
    )
});

/**
 * Unambiguous but not LR(k) for any k.
 *
 *     S → a S a | b S b | ε
 *
 * The middle of a palindrome is determined by its length, so there's one parse.
 * However, a parser reading from left to right can't know that it has reached
 * the middle until the input ends. This is a property of the language: every
 * LR(k) grammar has a deterministic pushdown automaton, and this language has
 * none. Hence, no other grammar would help. Returns the first half.
 */
const { palindrome } = fix<string, Expected<string>, { palindrome: string }>({
  palindrome: ({ palindrome }) =>
    alt(
      pure(""),
      map((_1, half, _2) => `a${half}`, text("a"), palindrome, text("a")),
      map((_1, half, _2) => `b${half}`, text("b"), palindrome, text("b"))
    )
});

type Keyword = "else" | "if" | "other";

const keyword = (expected: Keyword) =>
  satisfy<Keyword>((token) => token === expected, expected);

const makeIf = (_: Keyword, body: string) => `if { ${body} }`;

const makeIfElse = (
  _1: Keyword,
  consequent: string,
  _2: Keyword,
  alternate: string
) => `if { ${consequent} } else { ${alternate} }`;

/**
 * Ambiguous. Hence, neither LL(k) nor LR(k) for any k.
 *
 *     S → if S | if S else S | other
 *
 * In `if if other else other` the `else` can belong to either `if`. Every parse
 * is returned. The braces in the results show what belongs to what.
 */
const { danglingElse } = fix<
  Keyword,
  Expected<Keyword>,
  { danglingElse: string }
>({
  danglingElse: ({ danglingElse }) =>
    alt(
      keyword("other"),
      map(makeIf, keyword("if"), danglingElse),
      map(
        makeIfElse,
        keyword("if"),
        danglingElse,
        keyword("else"),
        danglingElse
      )
    )
});

type PackedIf = Forest<
  "other" | { consequent: PackedIf; alternate: PackedIf | null }
>;

/**
 * The same grammar as `danglingElse`, but `pack` keeps the parses of the same
 * tokens in one forest. It's still ambiguous. However, there's only one result.
 */
const { packedElse } = fix<
  Keyword,
  Expected<Keyword>,
  { packedElse: PackedIf }
>({
  packedElse: ({ packedElse }) =>
    pack(
      alt<Keyword, Expected<Keyword>, PackedIf["alternatives"][number]>(
        map((_) => "other", keyword("other")),
        map(
          (_, consequent) => ({ consequent, alternate: null }),
          keyword("if"),
          packedElse
        ),
        map(
          (_1, consequent, _2, alternate) => ({ consequent, alternate }),
          keyword("if"),
          packedElse,
          keyword("else"),
          packedElse
        )
      )
    )
});

/**
 * Counts the parses in a forest without listing them. Shared forests are counted
 * once. Only use it after parsing, because a forest grows during parsing.
 */
const countParses = (root: PackedIf): bigint => {
  const counts = new Map<PackedIf, bigint>();
  const count = (forest: PackedIf): bigint => {
    const known = counts.get(forest);
    if (known !== undefined) return known;
    let total = 0n;
    for (const tree of forest.alternatives)
      total +=
        tree === "other"
          ? 1n
          : count(tree.consequent) *
            (tree.alternate === null ? 1n : count(tree.alternate));
    counts.set(forest, total);
    return total;
  };
  return count(root);
};

/**
 * The same language as `danglingElse`, but unambiguous and LR(1).
 *
 *     S → O | C        O → if S | if C else O        C → if C else C | other
 *
 * An open statement (O) has an `if` without an `else`, and a closed one (C)
 * doesn't. Only a closed statement can come before an `else`. Hence, an `else`
 * belongs to the nearest `if`.
 */
const { nearestElse } = fix<
  Keyword,
  Expected<Keyword>,
  { nearestElse: string; open: string; closed: string }
>({
  nearestElse: ({ open, closed }) => alt(open, closed),
  open: ({ nearestElse, open, closed }) =>
    alt(
      map(makeIf, keyword("if"), nearestElse),
      map(makeIfElse, keyword("if"), closed, keyword("else"), open)
    ),
  closed: ({ closed }) =>
    alt(
      keyword("other"),
      map(makeIfElse, keyword("if"), closed, keyword("else"), closed)
    )
});

/**
 * Hidden left recursion.
 *
 *     S → N S b | c        N → x | ε
 *
 * S isn't the first symbol of its own rule, but N can be empty, so S can derive
 * S b. Every `b` needs its own N, and every N must be reduced before the first
 * token which isn't an `x`. Hence, a parser with bounded lookahead can't know how
 * many are needed, and the grammar isn't LR(k) for any k. It's also ambiguous:
 * xⁱ c bʲ has one parse for each way to give i of the j levels an `x`.
 */
const { hidden } = fix<
  string,
  Expected<string>,
  { hidden: string; nothing: string }
>({
  hidden: ({ hidden, nothing }) =>
    alt(
      text("c"),
      map((x, s, _) => `(${x}${s}b)`, nothing, hidden, text("b"))
    ),
  nothing: () => alt(pure(""), text("x"))
});

/** Exactly `count` copies of a parser. It's lazy, so only what's read is built. */
const repeat = <T, E, A>(
  parser: Parser<T, E, A>,
  count: number
): Parser<T, E, null> =>
  count === 0 ? pure(null) : bind(parser, () => repeat(parser, count - 1));

/**
 * Context sensitive but not context-free: aⁿ bⁿ cⁿ.
 *
 * A stack can compare the number of `a` with the number of `b`, but then it's
 * empty and can't check the `c`. That's why no context-free grammar exists, which
 * the pumping lemma proves. With `bind` the rest of the grammar depends on n.
 * Returns n.
 */
const abc: CharParser<number> = bind(
  fold(text("a"), 0, (count) => count + 1),
  (count) =>
    map((_1, _2) => count, repeat(text("b"), count), repeat(text("c"), count))
);

/**
 * Context sensitive but not context-free: the copy language w w.
 *
 * A stack returns the first half backwards. That's fine for a palindrome, but not
 * for a copy. The pumping lemma for aⁿ bⁿ aⁿ bⁿ makes it a proof. With `bind`
 * every prefix is a candidate for w, and `text` checks each one in parallel.
 * Returns w.
 */
const copy: CharParser<string> = bind(
  fold(oneOf("ab"), "", (word, char) => word + char),
  text
);

export type { Statement, Closer, Rule, Keyword, PackedIf };
export {
  brackets,
  statement,
  difference,
  closers,
  rules,
  palindrome,
  danglingElse,
  packedElse,
  countParses,
  nearestElse,
  hidden,
  repeat,
  abc,
  copy
};
