import type { Binary, Expected, Level, Unary } from "../../combinators";
import {
  fold,
  matching,
  noneOf,
  operators,
  optional,
  separatedBy,
  separatedBy1,
  text
} from "../../combinators";
import { parse } from "../../driver";
import type { Parser } from "../../parsers";
import { alt, bind, fail, fix, map, pure, read } from "../../parsers";

// A small language with the layout of Python. The parser reads characters. There's
// no lexer which turns indentation into INDENT and DEDENT tokens. Instead, a block
// measures the indentation of its first line, and `bind` builds the parser for the
// rest of the block from the measurement. Only spaces can indent a line.

type CharParser<A> = Parser<string, Expected<string>, A>;

type Expression =
  | { type: "binary"; operator: string; left: Expression; right: Expression }
  | { type: "call"; callee: Expression; parameters: Expression[] }
  | { type: "name"; name: string }
  | { type: "negate"; operand: Expression }
  | { type: "number"; value: number };

type Statement =
  | { type: "assign"; target: string; value: Expression }
  | { type: "def"; name: string; parameters: string[]; body: Statement[] }
  | { type: "expression"; value: Expression }
  | { type: "if"; clauses: Clause[]; otherwise: Statement[] | null }
  | { type: "pass" }
  | { type: "return"; value: Expression | null }
  | { type: "while"; condition: Expression; body: Statement[] };

interface Clause {
  condition: Expression;
  body: Statement[];
}

type ExpressionLevel = Level<string, Expected<string>, Expression>;

const concat = (left: string, right: string) => left + right;

const spaces: CharParser<null> = fold(text(" "), null, () => null);

/** Every lexeme owns the spaces after it, so there's one way to parse them. */
const lexeme = <A>(parser: CharParser<A>): CharParser<A> =>
  map((value, _) => value, parser, spaces);

const symbol = (expected: string): CharParser<string> => lexeme(text(expected));

/** A keyword which must be separated from what follows it. */
const keyword = (expected: string): CharParser<string> =>
  lexeme(text(`${expected} `));

const reserved = new Set([
  "def",
  "elif",
  "else",
  "if",
  "pass",
  "return",
  "while"
]);

const name: CharParser<string> = lexeme(
  bind(
    map(
      concat,
      matching(/[A-Z_a-z]/u, "a name"),
      fold(matching(/\w/u, "a name"), "", concat)
    ),
    (word) =>
      reserved.has(word)
        ? fail({ expected: "a name", received: word })
        : pure(word)
  )
);

const digit = matching(/\d/u, "a number");

const number: CharParser<Expression> = lexeme(
  map(
    (first, rest) => ({ type: "number", value: Number(first + rest) }),
    digit,
    fold(digit, "", concat)
  )
);

const negate: Unary<Expression> = (operand) => ({ type: "negate", operand });

const makeCall =
  (parameters: Expression[]): Unary<Expression> =>
  (callee) => ({ type: "call", callee, parameters });

const makeBinary =
  (operator: string): Binary<Expression> =>
  (left, right) => ({ type: "binary", operator, left, right });

const infix = (operator: string): CharParser<Binary<Expression>> =>
  map(makeBinary, symbol(operator));

const { expression } = fix<
  string,
  Expected<string>,
  { expression: Expression }
>({
  expression: ({ expression }) => {
    const atom = alt<string, Expected<string>, Expression>(
      map((word) => ({ type: "name", name: word }), name),
      number,
      map((_1, value, _2) => value, symbol("("), expression, symbol(")"))
    );
    const levels: ExpressionLevel[] = [
      { type: "none", operator: alt(infix("=="), infix("<"), infix(">")) },
      { type: "left", operator: alt(infix("+"), infix("-")) },
      { type: "left", operator: alt(infix("*"), infix("/")) },
      {
        type: "prefix",
        operator: map((_) => negate, symbol("-"))
      },
      {
        type: "postfix",
        operator: map(
          (_1, parameters, _2) => makeCall(parameters),
          symbol("("),
          separatedBy(expression, symbol(",")),
          symbol(")")
        )
      }
    ];
    return operators(atom, levels);
  }
});

const simpleStatement = alt<string, Expected<string>, Statement>(
  map((_) => ({ type: "pass" }), symbol("pass")),
  map(
    (target, _, value) => ({ type: "assign", target, value }),
    name,
    symbol("="),
    expression
  ),
  map((value) => ({ type: "expression", value }), expression),
  map((_) => ({ type: "return", value: null }), symbol("return")),
  map((_, value) => ({ type: "return", value }), keyword("return"), expression)
);

const comment: CharParser<null> = map(
  (_1, _2) => null,
  text("#"),
  fold(noneOf("\n"), null, () => null)
);

const endOfLine: CharParser<null> = map(
  (_1, _2) => null,
  optional(comment, null),
  text("\n")
);

/** Lines without a statement don't count, however they're indented. */
const blankLines: CharParser<null> = fold(
  map((_1, _2) => null, spaces, endOfLine),
  null,
  () => null
);

const newline: CharParser<null> = map((_1, _2) => null, endOfLine, blankLines);

const indentation: CharParser<number> = fold(
  text(" "),
  0,
  (count) => count + 1
);

// `indentation` returns every count up to the real one. The counts which are too
// small reject the next character instead of failing immediately. Otherwise, the
// error would belong to the previous character and it would never be reported.
const indentedBlock: CharParser<Statement[]> = read((received) =>
  fail({ expected: "an indented block", received })
);

// Two calls with the same indentation must return the same parser, because the
// engine only shares the work of a nonterminal among the uses of one object.
const blocks = new Map<number, CharParser<Statement[]>>();

/** One or more statements which are all indented by the same number of spaces. */
const block = (indent: number): CharParser<Statement[]> => {
  const known = blocks.get(indent);
  if (known !== undefined) return known;

  const nextLine = map((_1, _2) => null, newline, text(" ".repeat(indent)));

  const suite = alt(
    map((statement) => [statement], simpleStatement),
    bind(
      map((_, inner) => inner, newline, indentation),
      (inner): CharParser<Statement[]> =>
        inner > indent ? block(inner) : indentedBlock
    )
  );

  const clause = (word: string): CharParser<Clause> =>
    map(
      (_1, condition, _2, body) => ({ condition, body }),
      keyword(word),
      expression,
      symbol(":"),
      suite
    );

  const { clauses } = fix<string, Expected<string>, { clauses: Clause[] }>({
    clauses: ({ clauses }) =>
      alt(
        map((first) => [first], clause("if")),
        map(
          (init, _, last) => [...init, last],
          clauses,
          nextLine,
          clause("elif")
        )
      )
  });

  const statement = alt<string, Expected<string>, Statement>(
    simpleStatement,
    map((list) => ({ type: "if", clauses: list, otherwise: null }), clauses),
    map(
      (list, _1, _2, _3, otherwise) => ({
        type: "if",
        clauses: list,
        otherwise
      }),
      clauses,
      nextLine,
      symbol("else"),
      symbol(":"),
      suite
    ),
    map((loop) => ({ type: "while", ...loop }), clause("while")),
    map(
      (_1, title, _2, parameters, _3, _4, body) => ({
        type: "def",
        name: title,
        parameters,
        body
      }),
      keyword("def"),
      name,
      symbol("("),
      separatedBy(name, symbol(",")),
      symbol(")"),
      symbol(":"),
      suite
    )
  );

  const statements = separatedBy1(statement, nextLine);
  blocks.set(indent, statements);
  return statements;
};

const program: CharParser<Statement[]> = map(
  (_1, statements, _2) => statements,
  blankLines,
  alt(
    map((_) => [], spaces),
    block(0),
    map((statements, _1, _2) => statements, block(0), newline, spaces)
  ),
  optional(comment, null)
);

const parseProgram = (input: string) => parse(program, input);

export type { Expression, Clause, Statement };
export { parseProgram };
