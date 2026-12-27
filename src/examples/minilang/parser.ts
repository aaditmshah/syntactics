import type { Expected } from "../../combinators";
import {
  between,
  many,
  matching,
  optional,
  separatedBy,
  text
} from "../../combinators";
import type { Parsers } from "../../parsers";
import { alt, fix, map } from "../../parsers";
import type {
  CharParser,
  LexerRule,
  SourceOutcome,
  SourceToken,
  Span,
  TokenParser
} from "../source";
import {
  append,
  blockComment,
  keyword,
  lexeme,
  lineComment,
  oneOrMore,
  parseSource,
  spanning,
  symbol,
  symbols,
  token,
  whitespace,
  zeroOrMore
} from "../source";
import type {
  Block,
  Evaluate,
  Expression,
  Jump,
  Let,
  Name,
  Property,
  Statement,
  Target
} from "./ast";

// The lexer

const keywords = new Set([
  "break",
  "continue",
  "else",
  "false",
  "for",
  "function",
  "if",
  "let",
  "null",
  "return",
  "true",
  "while"
]);

const word: LexerRule = map(
  (first, rest) => {
    const name = first + rest;
    return lexeme(keywords.has(name) ? "keyword" : "name")(name);
  },
  matching(/[\p{L}_$]/u, "a name"),
  zeroOrMore(matching(/[\p{L}\p{N}_$]/u, "a name"))
);

const digits = oneOrMore(matching(/\d/u, "a digit"));

const number: LexerRule = map(
  (integer, fraction, exponent) =>
    lexeme("number")(integer + fraction + exponent),
  digits,
  optional(map(append, text("."), digits), ""),
  optional(
    map(
      (letter, sign, power) => letter + sign + power,
      matching(/e/iu, "an exponent"),
      optional(matching(/[+-]/u, "a sign"), ""),
      digits
    ),
    ""
  )
);

const hex = matching(/[\da-f]/iu, "a hexadecimal digit");

const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t", 0: "\0" };

const escapeSequence: CharParser<string> = map(
  (_backslash, char) => char,
  text("\\"),
  alt(
    map(
      (char) => escapes[char] ?? char,
      matching(/[nrt0"'\\]/u, "an escape character")
    ),
    map(
      (_u, a, b, c, d) =>
        String.fromCodePoint(Number.parseInt(a + b + c + d, 16)),
      matching(/u/u, "an escape character"),
      hex,
      hex,
      hex,
      hex
    )
  )
);

const quoted = (quote: string, plain: RegExp): LexerRule =>
  map(
    lexeme("string"),
    between(
      text(quote),
      zeroOrMore(alt(matching(plain, "a character"), escapeSequence)),
      text(quote)
    )
  );

const levels = [
  ["||"],
  ["&&"],
  ["==", "!="],
  ["<", "<=", ">", ">="],
  ["+", "-"],
  ["*", "/", "%"]
];

const assignments = ["=", "+=", "-=", "*=", "/=", "%="];

const rules: LexerRule[] = [
  whitespace,
  lineComment("//"),
  blockComment,
  word,
  number,
  quoted('"', /[^"\\\n]/u),
  quoted("'", /[^'\\\n]/u),
  symbols([
    ...levels.flat(),
    ...assignments,
    "**",
    "!",
    "?",
    ":",
    "=>",
    ".",
    ",",
    ";",
    "(",
    ")",
    "[",
    "]",
    "{",
    "}"
  ])
];

// The parser

const oneSymbol = (names: string[], label: string): TokenParser<SourceToken> =>
  alt(...names.map((name) => symbol(name, label)));

const identifier = (expected: string): TokenParser<Name> =>
  map(
    (first) => ({
      type: "name",
      name: first.text,
      start: first.start,
      end: first.end
    }),
    token("name", expected)
  );

const name = identifier("a name");

// An operator can follow any expression. One label keeps the errors short.
const operator = (...names: string[]) => oneSymbol(names, "an operator");

const unary = (first: SourceToken, operand: Expression): Expression => ({
  type: "unary",
  operator: first.text,
  operand,
  ...spanning(first, operand)
});

const binary = (
  left: Expression,
  sign: SourceToken,
  right: Expression
): Expression => ({
  type: "binary",
  operator: sign.text,
  left,
  right,
  ...spanning(left, right)
});

interface ParameterList extends Span {
  names: string[];
}

const parameterList = (opening?: string): TokenParser<ParameterList> =>
  map(
    (first, names, last) => ({
      names: names.map((parameter) => parameter.name),
      ...spanning(first, last)
    }),
    symbol("(", opening),
    separatedBy(name, symbol(",")),
    symbol(")")
  );

const functionLiteral = (
  first: Span,
  parameters: ParameterList,
  body: Block
): Expression => ({
  type: "function",
  parameters: parameters.names,
  body,
  ...spanning(first, body)
});

/** Every level of the expression grammar, the tightest first. */
interface Spine {
  unary: TokenParser<Expression>;
  power: TokenParser<Expression>;
  binaries: TokenParser<Expression>[];
  expression: TokenParser<Expression>;
}

interface Language {
  /** Expressions which start with neither a brace nor `function`. */
  atom: Expression;
  function: Expression;
  object: Expression;
  arrow: Expression;
  expression: Expression;
  /** An expression which doesn't start with a brace. */
  concise: Expression;
  /** An expression which starts with neither a brace nor `function`. */
  plain: Expression;
  block: Block;
  ifHead: Head;
  loopHead: Head;
  simple: Statement;
  /** A statement in which every `if` has an `else`. */
  closed: Statement;
  /** A statement which ends with an `if` without an `else`. */
  open: Statement;
  statement: Statement;
  item: Statement;
}

/** The start of a compound statement, which is waiting for its body. */
type Head = (body: Statement, alternate?: Statement) => Statement;

type Rules = Parsers<SourceToken, Expected<SourceToken>, Language>;

const makePostfix = (
  primary: TokenParser<Expression>,
  expression: TokenParser<Expression>
) =>
  fix<
    SourceToken,
    Expected<SourceToken>,
    { postfix: Expression; access: Target }
  >({
    postfix: (self) =>
      alt<SourceToken, Expected<SourceToken>, Expression>(
        primary,
        self.access,
        map(
          (callee, _open, values, close) => ({
            type: "call",
            callee,
            arguments: values,
            ...spanning(callee, close)
          }),
          self.postfix,
          operator("("),
          separatedBy(expression, symbol(",")),
          symbol(")")
        )
      ),
    access: (self) =>
      alt<SourceToken, Expected<SourceToken>, Target>(
        map(
          (object, _dot, key) => ({
            type: "index",
            object,
            index: {
              type: "literal",
              value: key.text,
              start: key.start,
              end: key.end
            },
            ...spanning(object, key)
          }),
          self.postfix,
          operator("."),
          // Keywords are allowed because nothing else can follow a dot.
          alt(token("name", "a name"), token("keyword", "a name"))
        ),
        map(
          (object, _open, index, close) => ({
            type: "index",
            object,
            index,
            ...spanning(object, close)
          }),
          self.postfix,
          operator("["),
          expression,
          symbol("]")
        )
      )
  });

/**
 * Builds the grammar of the expressions which start with `primary`. Only the
 * leftmost operand is restricted. The others come from `rest`. The unrestricted
 * grammar is its own `rest`.
 */
const makeSpine = (
  primary: TokenParser<Expression>,
  { expression, arrow }: Rules,
  rest?: Spine
): Spine => {
  const { postfix, access } = makePostfix(primary, expression);

  // The operand of a sign can't be the base of a power, i.e. `-2 ** 2` is an
  // error, just like in JavaScript.
  const tight = fix<
    SourceToken,
    Expected<SourceToken>,
    { unary: Expression; power: Expression }
  >({
    unary: (self) =>
      alt(
        postfix,
        map(
          unary,
          oneSymbol(["!", "-"], "an expression"),
          rest?.unary ?? self.unary
        )
      ),
    power: (self) =>
      alt(
        self.unary,
        map(binary, postfix, operator("**"), rest?.power ?? self.power)
      )
  });

  let tighter = tight.power;
  const binaries = [...levels].reverse().map((names, index) => {
    const left = tighter;
    const right = rest?.binaries[index - 1] ?? rest?.power ?? tighter;
    tighter = fix<SourceToken, Expected<SourceToken>, { level: Expression }>({
      level: ({ level }) =>
        alt(left, map(binary, level, operator(...names), right))
    }).level;
    return tighter;
  });

  const conditional: TokenParser<Expression> = map(
    (test, _question, consequent, _colon, alternate) => ({
      type: "conditional",
      test,
      consequent,
      alternate,
      ...spanning(test, alternate)
    }),
    tighter,
    operator("?"),
    expression,
    symbol(":"),
    expression
  );

  const assignment: TokenParser<Expression> = map(
    (target, sign, value) => ({
      type: "assignment",
      target,
      operator: sign.text.slice(0, -1),
      value,
      ...spanning(target, value)
    }),
    alt<SourceToken, Expected<SourceToken>, Target>(
      identifier("an expression"),
      access
    ),
    operator(...assignments),
    expression
  );

  return {
    ...tight,
    binaries,
    expression: alt(tighter, conditional, assignment, arrow)
  };
};

const literal = (
  value: boolean | number | string | null,
  span: Span
): Expression => ({ type: "literal", value, start: span.start, end: span.end });

const constant = (keywordName: string, value: boolean | null) =>
  map((first) => literal(value, first), keyword(keywordName, "an expression"));

const property = (expression: TokenParser<Expression>): TokenParser<Property> =>
  map(
    (key, _colon, value) => ({ key: key.text, value }),
    alt(
      token("name", "a key"),
      token("keyword", "a key"),
      token("string", "a key")
    ),
    symbol(":"),
    expression
  );

const letStatement = (expression: TokenParser<Expression>): TokenParser<Let> =>
  map(
    (first, variable, _equals, value, last) => ({
      type: "let",
      name: variable.name,
      value,
      ...spanning(first, last)
    }),
    keyword("let", "a statement"),
    name,
    symbol("="),
    expression,
    symbol(";")
  );

const evaluate = (expression: TokenParser<Expression>): TokenParser<Evaluate> =>
  map(
    (value, last) => ({
      type: "evaluate",
      expression: value,
      ...spanning(value, last)
    }),
    expression,
    symbol(";")
  );

const jump = (type: Jump["type"]): TokenParser<Statement> =>
  map(
    (first, last) => ({ type, ...spanning(first, last) }),
    keyword(type, "a statement"),
    symbol(";")
  );

const loop = (head: Head, body: Statement) => head(body);

const ifElse = (
  head: Head,
  consequent: Statement,
  _else: SourceToken,
  alternate: Statement
) => head(consequent, alternate);

const language: Rules = fix<SourceToken, Expected<SourceToken>, Language>({
  atom: ({ expression }) =>
    alt<SourceToken, Expected<SourceToken>, Expression>(
      identifier("an expression"),
      map(
        (first) => literal(Number(first.text), first),
        token("number", "an expression")
      ),
      map(
        (first) => literal(first.text, first),
        token("string", "an expression")
      ),
      constant("true", true),
      constant("false", false),
      constant("null", null),
      between(symbol("(", "an expression"), expression, symbol(")")),
      map(
        (first, items, last) => ({
          type: "array",
          items,
          ...spanning(first, last)
        }),
        symbol("[", "an expression"),
        separatedBy(expression, symbol(",")),
        symbol("]")
      )
    ),
  object: ({ expression }) =>
    map(
      (first, properties, last) => ({
        type: "object",
        properties,
        ...spanning(first, last)
      }),
      symbol("{", "an expression"),
      separatedBy(property(expression), symbol(",")),
      symbol("}")
    ),
  function: ({ block }) =>
    map(
      functionLiteral,
      keyword("function", "an expression"),
      parameterList(),
      block
    ),
  arrow: ({ block, concise }) =>
    map(
      (parameters, _arrow, body) =>
        functionLiteral(parameters, parameters, body),
      // A group can start in the same way. Both are parsed until the arrow, or its
      // absence, decides.
      alt<SourceToken, Expected<SourceToken>, ParameterList>(
        map(
          ({ start, end, ...first }) => ({ names: [first.name], start, end }),
          identifier("an expression")
        ),
        parameterList("an expression")
      ),
      operator("=>"),
      alt(
        block,
        map(
          (value): Block => ({
            type: "block",
            statements: [
              { type: "return", value, start: value.start, end: value.end }
            ],
            start: value.start,
            end: value.end
          }),
          concise
        )
      )
    ),
  // The spines are made only once because `fix` calls these functions again at
  // every token.
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- called later
  expression: () => full.expression,
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- called later
  concise: () => concise.expression,
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- called later
  plain: () => plain.expression,
  block: ({ item }) =>
    map(
      (first, statements, last) => ({
        type: "block",
        statements,
        ...spanning(first, last)
      }),
      symbol("{", "a statement"),
      many(item),
      symbol("}")
    ),
  ifHead: ({ expression }) =>
    map(
      (first, _open, test, _close) => (consequent, alternate) => ({
        type: "if",
        test,
        consequent,
        alternate: alternate ?? null,
        ...spanning(first, alternate ?? consequent)
      }),
      keyword("if", "a statement"),
      symbol("("),
      expression,
      symbol(")")
    ),
  loopHead: ({ expression }) =>
    alt<SourceToken, Expected<SourceToken>, Head>(
      map(
        (first, _open, test, _close) => (body) => ({
          type: "while",
          test,
          body,
          ...spanning(first, body)
        }),
        keyword("while", "a statement"),
        symbol("("),
        expression,
        symbol(")")
      ),
      map(
        (first, _open, initial, test, _semicolon, update, _close) =>
          (body) => ({
            type: "for",
            initial,
            test,
            update,
            body,
            ...spanning(first, body)
          }),
        keyword("for", "a statement"),
        symbol("("),
        alt<SourceToken, Expected<SourceToken>, Evaluate | Let | null>(
          letStatement(expression),
          evaluate(expression),
          map(() => null, symbol(";"))
        ),
        optional(expression, null),
        symbol(";"),
        optional(expression, null),
        symbol(")")
      )
    ),
  simple: ({ block, plain, expression }) =>
    alt<SourceToken, Expected<SourceToken>, Statement>(
      block,
      evaluate(plain),
      jump("break"),
      jump("continue"),
      map(
        (first, value, last) => ({
          type: "return",
          value,
          ...spanning(first, last)
        }),
        keyword("return", "a statement"),
        optional(expression, null),
        symbol(";")
      )
    ),
  // The dangling else: an `else` belongs to the nearest `if`. Hence, whatever is
  // between an `if` and its `else` must not end with an `if` without an `else`.
  closed: ({ simple, loopHead, ifHead, closed }) =>
    alt(
      simple,
      map(loop, loopHead, closed),
      map(ifElse, ifHead, closed, keyword("else"), closed)
    ),
  open: ({ loopHead, ifHead, closed, open, statement }) =>
    alt(
      map(loop, loopHead, open),
      map(loop, ifHead, statement),
      map(ifElse, ifHead, closed, keyword("else"), open)
    ),
  statement: ({ closed, open }) => alt(closed, open),
  // Declarations can't be the body of an `if` or a loop.
  item: ({ statement, expression, block }) =>
    alt<SourceToken, Expected<SourceToken>, Statement>(
      statement,
      letStatement(expression),
      map(
        (first, variable, parameters, body) => ({
          type: "let",
          name: variable.name,
          value: functionLiteral(first, parameters, body),
          ...spanning(first, body)
        }),
        keyword("function", "a statement"),
        name,
        parameterList(),
        block
      )
    )
});

const full = makeSpine(
  alt(language.atom, language.object, language.function),
  language
);

const concise = makeSpine(
  alt(language.atom, language.function),
  language,
  full
);

const plain = makeSpine(language.atom, language, full);

const program: TokenParser<Statement[]> = many(language.item);

/** Parses any number of statements. */
const parseProgram = (input: string): SourceOutcome<Statement[]> =>
  parseSource(rules, program, input);

export { rules, program, parseProgram };
