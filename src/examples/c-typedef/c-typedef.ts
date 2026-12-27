import type { Binary, Expected, Unary } from "../../combinators";
import {
  between,
  fold,
  matching,
  oneOf,
  operators,
  satisfy,
  separatedBy
} from "../../combinators";
import type { ParseFailure } from "../../driver";
import { parse, tokenize } from "../../driver";
import type { Parser } from "../../parsers";
import { alt, bind, fix, map, pure } from "../../parsers";

// In C, `T * x;` declares a pointer if T is a type, and multiplies otherwise. The
// usual solution is the "lexer hack": the parser tells the lexer which names are
// types, and the lexer returns a different kind of token for them. Here, the lexer
// knows nothing about types. Every statement returns the names which are types
// after it, and `bind` builds the parser for the next statement from them.
//
// Only a fragment of C is supported: blocks, expressions, casts, and declarations
// with one specifier and any number of (parenthesized) pointers.

interface CToken {
  type: "identifier" | "keyword" | "number" | "symbol";
  text: string;
}

type TokenParser<A> = Parser<CToken, Expected<CToken>, A>;

interface CType {
  specifier: string;
  pointers: number;
}

type CExpression =
  | { type: "binary"; operator: string; left: CExpression; right: CExpression }
  | { type: "call"; callee: CExpression; parameters: CExpression[] }
  | { type: "cast"; to: CType; operand: CExpression }
  | { type: "number"; value: number }
  | { type: "unary"; operator: string; operand: CExpression }
  | { type: "variable"; name: string };

interface Declarator {
  name: string;
  pointers: number;
}

interface Declaration extends Declarator {
  initializer: CExpression | null;
}

type CStatement =
  | { type: "block"; body: CStatement[] }
  | { type: "declaration"; specifier: string; declarations: Declaration[] }
  | { type: "expression"; value: CExpression }
  | { type: "typedef"; specifier: string; declarations: Declaration[] };

/** The names which are types. It's never changed, because parses can share it. */
type Types = ReadonlySet<string>;

/** What was parsed, and the types which are known after it. */
interface Step<A> {
  value: A;
  types: Types;
}

type Statements = { last: CStatement; init: Statements } | null;

const primitives = new Set(["char", "double", "float", "int", "long", "void"]);

const concat = (left: string, right: string) => left + right;

const digit = matching(/\d/u, "a digit");

const lex = (input: string) =>
  tokenize(
    [
      map((_) => null, oneOf(" \t\n")),
      map(
        (first, rest): CToken => {
          const word = first + rest;
          const isKeyword = primitives.has(word) || word === "typedef";
          return { type: isKeyword ? "keyword" : "identifier", text: word };
        },
        matching(/[A-Z_a-z]/u, "a name"),
        fold(matching(/\w/u, "a name"), "", concat)
      ),
      map(
        (first, rest): CToken => ({ type: "number", text: first + rest }),
        digit,
        fold(digit, "", concat)
      ),
      map(
        (symbol): CToken => ({ type: "symbol", text: symbol }),
        oneOf("(){}=+-*/&,;")
      )
    ],
    input
  );

const exactly = (text: string): TokenParser<string> =>
  map(
    (token) => token.text,
    satisfy<CToken>((token) => token.text === text, JSON.stringify(text))
  );

const identifier: TokenParser<string> = map(
  (token) => token.text,
  satisfy<CToken>(({ type }) => type === "identifier", "a name")
);

const number: TokenParser<CExpression> = map(
  (token) => ({ type: "number", value: Number(token.text) }),
  satisfy<CToken>(({ type }) => type === "number", "a number")
);

const makeBinary =
  (operator: string): Binary<CExpression> =>
  (left, right) => ({ type: "binary", operator, left, right });

const makeUnary =
  (operator: string): Unary<CExpression> =>
  (operand) => ({ type: "unary", operator, operand });

const makeCast =
  (specifier: string, pointers: number): Unary<CExpression> =>
  (operand) => ({ type: "cast", to: { specifier, pointers }, operand });

const makeCall =
  (parameters: CExpression[]): Unary<CExpression> =>
  (callee) => ({ type: "call", callee, parameters });

const infix = (operator: string) => map(makeBinary, exactly(operator));

const prefix = (operator: string) => map(makeUnary, exactly(operator));

interface Grammar {
  specifier: TokenParser<string>;
  expression: TokenParser<CExpression>;
}

const grammars = new WeakMap<Types, Grammar>();

/** The part of the grammar which depends on what's a type but doesn't change it. */
const grammarOf = (types: Types): Grammar => {
  const known = grammars.get(types);
  if (known !== undefined) return known;

  const specifier: TokenParser<string> = map(
    (token) => token.text,
    satisfy<CToken>(
      ({ text }) => primitives.has(text) || types.has(text),
      "a type"
    )
  );

  const variable: TokenParser<CExpression> = map(
    (token) => ({ type: "variable", name: token.text }),
    satisfy<CToken>(
      ({ type, text }) => type === "identifier" && !types.has(text),
      "a variable"
    )
  );

  const { expression } = fix<
    CToken,
    Expected<CToken>,
    { expression: CExpression }
  >({
    expression: ({ expression }) =>
      operators(
        alt(variable, number, between(exactly("("), expression, exactly(")"))),
        [
          { type: "right", operator: infix("=") },
          { type: "left", operator: alt(infix("+"), infix("-")) },
          { type: "left", operator: alt(infix("*"), infix("/")) },
          {
            type: "prefix",
            operator: alt(
              prefix("*"),
              prefix("&"),
              prefix("-"),
              map(
                (_1, name, pointers, _2) => makeCast(name, pointers),
                exactly("("),
                specifier,
                fold(exactly("*"), 0, (count) => count + 1),
                exactly(")")
              )
            )
          },
          {
            type: "postfix",
            operator: map(
              makeCall,
              between(
                exactly("("),
                separatedBy(expression, exactly(",")),
                exactly(")")
              )
            )
          }
        ]
      )
  });

  const grammar = { specifier, expression };
  grammars.set(types, grammar);
  return grammar;
};

const { declarator } = fix<
  CToken,
  Expected<CToken>,
  { declarator: Declarator }
>({
  declarator: ({ declarator }) =>
    alt(
      map((name) => ({ name, pointers: 0 }), identifier),
      map(
        (_, { name, pointers }) => ({ name, pointers: pointers + 1 }),
        exactly("*"),
        declarator
      ),
      between(exactly("("), declarator, exactly(")"))
    )
});

/** A new name hides the old one, whether it was a type or a variable. */
const declare = (types: Types, name: string, isType: boolean): Types => {
  if (types.has(name) === isType) return types;
  return new Set(
    isType ? [...types, name] : [...types].filter((type) => type !== name)
  );
};

// A name is declared immediately after its declarator. Hence, its initializer and
// the declarators after it already see it.
const declarationsAfter = (
  init: Declaration[],
  before: Types,
  isTypedef: boolean
): TokenParser<Step<Declaration[]>> =>
  bind(declarator, ({ name, pointers }) => {
    const types = declare(before, name, isTypedef);
    const withoutInitializer: TokenParser<CExpression | null> = pure(null);
    const initializer = isTypedef
      ? withoutInitializer
      : alt(
          withoutInitializer,
          map((_, value) => value, exactly("="), grammarOf(types).expression)
        );
    return bind(initializer, (value) => {
      const declarations = [...init, { name, pointers, initializer: value }];
      return alt(
        pure({ value: declarations, types }),
        bind(exactly(","), () =>
          declarationsAfter(declarations, types, isTypedef)
        )
      );
    });
  });

const toArray = (statements: Statements): CStatement[] => {
  const array: CStatement[] = [];
  for (let rest = statements; rest !== null; rest = rest.init)
    array.push(rest.last);
  return array.reverse();
};

const statement = (
  types: Types,
  body: () => TokenParser<Statements>
): TokenParser<Step<CStatement>> => {
  const { specifier, expression } = grammarOf(types);
  const semicolon = exactly(";");
  return alt<CToken, Expected<CToken>, Step<CStatement>>(
    map(
      (value, _) => ({ value: { type: "expression", value }, types }),
      expression,
      semicolon
    ),
    // The types which are declared in a block are unknown after it. The body is
    // built after reading the brace. Otherwise, building it would never end.
    bind(exactly("{"), () =>
      map(
        (statements, _) => ({
          value: { type: "block", body: toArray(statements) },
          types
        }),
        body(),
        exactly("}")
      )
    ),
    bind(specifier, (name) =>
      map(
        (step, _) => ({
          value: {
            type: "declaration",
            specifier: name,
            declarations: step.value
          },
          types: step.types
        }),
        declarationsAfter([], types, false),
        semicolon
      )
    ),
    bind(
      map((_, name) => name, exactly("typedef"), specifier),
      (name) =>
        map(
          (step, _) => ({
            value: {
              type: "typedef",
              specifier: name,
              declarations: step.value
            },
            types: step.types
          }),
          declarationsAfter([], types, true),
          semicolon
        )
    )
  );
};

/** Accumulates the statements, so that no work is pending after each of them. */
const statementsAfter = (
  init: Statements,
  types: Types
): TokenParser<Statements> =>
  alt(
    pure(init),
    bind(
      statement(types, () => statementsAfter(null, types)),
      (step) => statementsAfter({ last: step.value, init }, step.types)
    )
  );

type COutcome =
  | ParseFailure<Expected<CToken>>
  | { success: true; values: CStatement[][] };

/** Parses a program. If it fails then `index` is the offset of the bad token. */
const parseC = (input: string): COutcome => {
  const lexed = lex(input);
  if (!lexed.success)
    return {
      success: false,
      reason: "rejected",
      index: lexed.index,
      errors: [],
      expected: []
    };
  const { tokens } = lexed;
  const outcome = parse(
    statementsAfter(null, new Set()),
    tokens.map(({ value }) => value)
  );
  if (!outcome.success)
    return { ...outcome, index: tokens[outcome.index]?.start ?? input.length };
  // Every prefix of a program is a program. Hence, the parser would build an array
  // for each of them if it did this itself.
  return {
    success: true,
    values: outcome.values.map((statements) => toArray(statements))
  };
};

export type { CToken, CType, CExpression, Declaration, CStatement, COutcome };
export { parseC };
