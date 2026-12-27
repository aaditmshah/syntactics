import type { Binary, Expected, Level } from "../../combinators";
import {
  between,
  many,
  matching,
  operators,
  optional,
  satisfy,
  separatedBy1,
  text
} from "../../combinators";
import type { Parsers } from "../../parsers";
import { alt, fix, map } from "../../parsers";
import type {
  CharParser,
  Kind,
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
  Branch,
  Case,
  ColumnConstraint,
  ColumnDefinition,
  CommonTable,
  CreateTable,
  DataType,
  Expression,
  Join,
  JoinCondition,
  JoinKind,
  Order,
  Projection,
  Query,
  QueryBody,
  Reference,
  Select,
  SetOperation,
  Star,
  Statement,
  Table,
  TableConstraint,
  TableReference,
  Update,
  With
} from "./ast";

// The lexer

// These can't be names without quotes. Hence, `SELECT a FROM b` isn't also a
// column with the alias `FROM`. The words which are only sometimes special, e.g.
// `FIRST`, aren't here. The grammar accepts them as names. See `word`.
const reserved = new Set(
  `ALL AND AS ASC BETWEEN BY CASE CAST CHECK CREATE CROSS DEFAULT DELETE DESC
  DISTINCT ELSE END ESCAPE EXCEPT EXISTS FALSE FOREIGN FROM FULL GROUP HAVING IN
  INNER INSERT INTERSECT INTO IS JOIN LEFT LIKE LIMIT NATURAL NOT NULL OFFSET ON
  OR ORDER OUTER PRIMARY REFERENCES RIGHT SELECT SET TABLE THEN TRUE UNION UNIQUE
  UPDATE USING VALUES WHEN WHERE WITH`.split(/\s+/u)
);

const identifier: LexerRule = map(
  (first, rest) => {
    const name = first + rest;
    const upper = name.toUpperCase();
    return reserved.has(upper)
      ? lexeme("keyword")(upper)
      : lexeme("name")(name);
  },
  matching(/[\p{L}_]/u, "a name"),
  zeroOrMore(matching(/[\p{L}\p{N}_$]/u, "a name"))
);

const digits = oneOrMore(matching(/\d/u, "a digit"));

const fraction = map(append, text("."), digits);

const number: LexerRule = map(
  (mantissa, exponent) => lexeme("number")(mantissa + exponent),
  alt(digits, fraction, map(append, digits, fraction)),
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

// A quote is escaped by doubling it. The longest match makes this unambiguous.
const quoted = (kind: Kind, quote: string, plain: RegExp): LexerRule => {
  const doubled: CharParser<string> = map(
    () => quote,
    text(quote),
    text(quote)
  );
  return map(
    lexeme(kind),
    between(
      text(quote),
      zeroOrMore(alt(matching(plain, "a character"), doubled)),
      text(quote)
    )
  );
};

const comparisons = ["=", "<>", "!=", "<", "<=", ">", ">="];

const rules: LexerRule[] = [
  whitespace,
  lineComment("--"),
  blockComment,
  identifier,
  number,
  quoted("string", "'", /[^']/u),
  quoted("name", '"', /[^"]/u),
  symbols([...comparisons, ..."|| + - * / % ( ) . , ;".split(" ")])
];

// Small parsers

type Grammar<A> = Parsers<SourceToken, Expected<SourceToken>, A>;

const one = <A>(...parsers: TokenParser<A>[]): TokenParser<A> =>
  alt(...parsers);

/** Accepts a word which isn't reserved, e.g. `FIRST`. */
const word = (name: string): TokenParser<SourceToken> =>
  satisfy(
    (received) =>
      received.kind === "name" && received.text.toUpperCase() === name,
    JSON.stringify(name)
  );

/** The offsets from the first part to the last one which is present. */
const cover = (
  { start, end: firstEnd }: Span,
  ...rest: (Span | null | undefined)[]
): Span => {
  let end = firstEnd;
  for (const span of rest) end = span?.end ?? end;
  return { start, end };
};

const second = <A>(_first: unknown, value: A): A => value;

const isPresent = (value: SourceToken | null) => value !== null;

const comma = symbol(",");

const group = <A>(parser: TokenParser<A>): TokenParser<A> =>
  between(symbol("("), parser, symbol(")"));

const name = token("name", "a name");

const alias: TokenParser<SourceToken | null> = optional(
  one(name, map(second, keyword("AS"), name)),
  null
);

const names: TokenParser<string[]> = map(
  (items) => items.map((item) => item.text),
  separatedBy1(name, comma)
);

interface Path extends Span {
  path: string[];
}

const path = (expected: string): TokenParser<Path> =>
  map(
    (first, rest) => ({
      path: [first, ...rest].map((part) => part.text),
      ...cover(first, rest.at(-1))
    }),
    token("name", expected),
    optional(map(second, symbol("."), separatedBy1(name, symbol("."))), [])
  );

const table: TokenParser<Table> = map(
  (first, last) => ({
    type: "table",
    path: first.path,
    alias: last === null ? null : last.text,
    ...cover(first, last)
  }),
  path("a table"),
  alias
);

const dataType: TokenParser<DataType> = map(
  (first, parameters) => ({
    name: first.text,
    parameters: parameters.items.map((item) => Number(item.text)),
    start: first.start,
    end: Math.max(first.end, parameters.end)
  }),
  token("name", "a type"),
  optional(
    map(
      (_open, items, last) => ({ items, end: last.end }),
      symbol("("),
      separatedBy1(token("number", "a number"), comma),
      symbol(")")
    ),
    { items: [], end: 0 }
  )
);

// The nodes of expressions

const literal = (
  value: boolean | number | string | null,
  { start, end }: Span
): Expression => ({ type: "literal", value, start, end });

const constant = (keywordName: string, value: boolean | null) =>
  map((first) => literal(value, first), keyword(keywordName, "an expression"));

const binary = (
  anyOperator: TokenParser<SourceToken>
): TokenParser<Binary<Expression>> =>
  map(
    (operator) => (left, right) => ({
      type: "binary",
      operator: operator.text === "!=" ? "<>" : operator.text,
      left,
      right,
      ...spanning(left, right)
    }),
    anyOperator
  );

const prefix =
  (operator: SourceToken) =>
  (operand: Expression): Expression => ({
    type: "unary",
    operator: operator.text,
    operand,
    ...spanning(operator, operand)
  });

// An operator can follow any expression. One label keeps the errors short.
const operator = (...operatorNames: string[]) =>
  one(...operatorNames.map((item) => symbol(item, "an operator")));

const operatorKeyword = (keywordName: string) =>
  keyword(keywordName, "an operator");

const negation = map(isPresent, optional(operatorKeyword("NOT"), null));

type ExpressionLevel = Level<SourceToken, Expected<SourceToken>, Expression>;

// The operands of BETWEEN, IN and LIKE are tighter than AND. Hence, the first AND
// after BETWEEN always belongs to it.
const tightLevels: ExpressionLevel[] = [
  { type: "left", operator: binary(operator("||")) },
  { type: "left", operator: binary(operator("+", "-")) },
  { type: "left", operator: binary(operator("*", "/", "%")) },
  {
    type: "prefix",
    operator: map(
      prefix,
      one(symbol("-", "an expression"), symbol("+", "an expression"))
    )
  }
];

type Predicate = (operand: Expression) => Expression;

const looseLevels = (predicate: TokenParser<Predicate>): ExpressionLevel[] => [
  { type: "left", operator: binary(operatorKeyword("OR")) },
  { type: "left", operator: binary(operatorKeyword("AND")) },
  { type: "prefix", operator: map(prefix, keyword("NOT", "an expression")) },
  {
    type: "postfix",
    operator: map(
      (_is, negated, last) => (operand) => ({
        type: "isNull",
        operand,
        negated,
        ...spanning(operand, last)
      }),
      operatorKeyword("IS"),
      map(isPresent, optional(keyword("NOT"), null)),
      keyword("NULL")
    )
  },
  { type: "none", operator: binary(operator(...comparisons)) },
  { type: "postfix", operator: predicate }
];

// The grammar

interface Tail extends Pick<Query, "limit" | "offset" | "orderBy"> {
  end: number;
}

const emptyTail: Tail = {
  orderBy: [],
  limit: null,
  offset: null,
  end: 0
};

interface WithClause extends Span {
  value: With;
}

const makeQuery = (
  first: WithClause | null,
  body: QueryBody,
  { orderBy, limit, offset, end }: Tail
): Query => ({
  type: "query",
  with: first === null ? null : first.value,
  body,
  orderBy,
  limit,
  offset,
  start: (first ?? body).start,
  end: Math.max(body.end, end)
});

const makeSetOperation = (
  left: QueryBody,
  setOperator: SourceToken,
  quantifier: SourceToken | null,
  right: QueryBody
): SetOperation => ({
  type: "set",
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- one of the keywords
  operator: setOperator.text.toLowerCase() as SetOperation["operator"],
  all: quantifier?.text === "ALL",
  left,
  right,
  ...spanning(left, right)
});

const quantifier = optional(one(keyword("ALL"), keyword("DISTINCT")), null);

interface Language {
  primary: Expression;
  operand: Expression;
  predicate: Predicate;
  expression: Expression;
  case: Case;

  tablePrimary: TableReference;
  joined: Join;
  /** A join between parentheses. */
  nested: Join;
  tableReference: TableReference;

  select: Select;
  /** A query between parentheses. */
  parens: Query;
  queryOperand: QueryBody;
  intersect: SetOperation;
  union: SetOperation;
  orderBy: Order[];
  tail: Tail;
  withClause: WithClause;
  /** A query which isn't entirely between parentheses. */
  bareQuery: Query;
  query: Query;
}

const makeWhere = (
  expression: TokenParser<Expression>
): TokenParser<Expression | null> =>
  optional(map(second, keyword("WHERE"), expression), null);

const makeBranch = (expression: TokenParser<Expression>): TokenParser<Branch> =>
  map(
    (_when, test, _then, result) => ({ test, result }),
    keyword("WHEN"),
    expression,
    keyword("THEN"),
    expression
  );

const makeJoin = (
  kind: JoinKind,
  left: TableReference,
  right: TableReference,
  condition: JoinCondition,
  last: Span
): Join => ({
  type: "join",
  kind,
  left,
  right,
  condition,
  ...spanning(left, last)
});

interface NullsOrder extends Span {
  value: "first" | "last";
}

type Limits = Pick<Query, "limit" | "offset">;

interface InsertSource extends Span {
  value: Expression[][] | Query;
}

const makeTail = (orderBy: Order[], { limit, offset }: Limits): Tail => ({
  orderBy,
  limit,
  offset,
  end: cover({ start: 0, end: 0 }, orderBy.at(-1), limit, offset).end
});

const joinKind: TokenParser<JoinKind> = one<JoinKind>(
  map(() => "inner", optional(keyword("INNER"), null)),
  ...(["left", "right", "full"] as const).map((kind) =>
    map(
      (_kind, _outer) => kind,
      keyword(kind.toUpperCase()),
      optional(keyword("OUTER"), null)
    )
  )
);

const language: Grammar<Language> = fix<
  SourceToken,
  Expected<SourceToken>,
  Language
>({
  primary: ({ expression, bareQuery, query, case: caseExpression }) =>
    one<Expression>(
      map(
        (first) => literal(Number(first.text), first),
        token("number", "an expression")
      ),
      map(
        (first) => literal(first.text, first),
        token("string", "an expression")
      ),
      constant("TRUE", true),
      constant("FALSE", false),
      constant("NULL", null),
      map((column) => ({ type: "column", ...column }), path("an expression")),
      // A literal of another type, e.g. `DATE '2020-01-01'`.
      map(
        (first, value) => ({
          type: "cast",
          operand: literal(value.text, value),
          to: {
            name: first.text,
            parameters: [],
            start: first.start,
            end: first.end
          },
          ...spanning(first, value)
        }),
        token("name", "an expression"),
        token("string", "a string")
      ),
      map(
        (first, _open, distinct, values, last) => ({
          type: "call",
          name: first.text,
          distinct: distinct?.text === "DISTINCT",
          arguments: values,
          ...spanning(first, last)
        }),
        token("name", "an expression"),
        symbol("("),
        quantifier,
        separatedBy1(expression, comma),
        symbol(")")
      ),
      map(
        (first, _open, star, last) => ({
          type: "call",
          name: first.text,
          distinct: false,
          arguments: star === null ? [] : "*",
          ...spanning(first, last)
        }),
        token("name", "an expression"),
        symbol("("),
        optional(symbol("*"), null),
        symbol(")")
      ),
      map(
        (first, _open, operand, _as, to, last) => ({
          type: "cast",
          operand,
          to,
          ...spanning(first, last)
        }),
        keyword("CAST", "an expression"),
        symbol("("),
        expression,
        keyword("AS"),
        dataType,
        symbol(")")
      ),
      caseExpression,
      map(
        (first, _open, subquery, last) => ({
          type: "exists",
          query: subquery,
          ...spanning(first, last)
        }),
        keyword("EXISTS", "an expression"),
        symbol("("),
        query,
        symbol(")")
      ),
      // The parentheses of `((SELECT 1))` could belong to the query or to the
      // expression. Only one pair belongs to the query.
      map(
        (first, subquery, last) => ({
          type: "subquery",
          query: subquery,
          ...spanning(first, last)
        }),
        symbol("(", "an expression"),
        bareQuery,
        symbol(")")
      ),
      between(symbol("(", "an expression"), expression, symbol(")"))
    ),
  // The operators are made only once because `fix` calls these functions again at
  // every token.
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- called later
  operand: () => operandLevels,
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- called later
  expression: () => expressionLevels,
  predicate: ({ operand, expression, bareQuery }) =>
    one<Predicate>(
      map(
        (negated, _between, low, _and, high) => (value) => ({
          type: "between",
          operand: value,
          low,
          high,
          negated,
          ...spanning(value, high)
        }),
        negation,
        operatorKeyword("BETWEEN"),
        operand,
        keyword("AND"),
        operand
      ),
      map(
        (negated, _like, pattern, escapeWith) => (value) => ({
          type: "like",
          operand: value,
          pattern,
          escape: escapeWith,
          negated,
          ...cover(value, pattern, escapeWith)
        }),
        negation,
        operatorKeyword("LIKE"),
        operand,
        optional(map(second, keyword("ESCAPE"), operand), null)
      ),
      map(
        (negated, _in, _open, options, last) => (value) => ({
          type: "in",
          operand: value,
          options,
          negated,
          ...spanning(value, last)
        }),
        negation,
        operatorKeyword("IN"),
        symbol("("),
        one<Expression[] | Query>(bareQuery, separatedBy1(expression, comma)),
        symbol(")")
      )
    ),
  case: ({ expression }) =>
    map(
      (first, subject, branches, otherwise, last) => ({
        type: "case",
        subject,
        branches,
        otherwise,
        ...spanning(first, last)
      }),
      keyword("CASE", "an expression"),
      optional(expression, null),
      map(
        (branch, branches) => [branch, ...branches],
        makeBranch(expression),
        many(makeBranch(expression))
      ),
      optional(map(second, keyword("ELSE"), expression), null),
      keyword("END")
    ),

  tablePrimary: ({ query, nested }) =>
    one<TableReference>(
      table,
      map(
        (first, derived, _close, _as, last) => ({
          type: "derived",
          query: derived,
          alias: last.text,
          ...spanning(first, last)
        }),
        symbol("(", "a table"),
        query,
        symbol(")"),
        optional(keyword("AS"), null),
        name
      ),
      nested
    ),
  nested: ({ joined, nested }) =>
    between(symbol("(", "a table"), one<Join>(joined, nested), symbol(")")),
  // The right operand of a join without a condition can't be another join. If it
  // could then `a CROSS JOIN b CROSS JOIN c` would be ambiguous. A condition works
  // like a closing parenthesis. Hence, `a JOIN b JOIN c ON … ON …` isn't.
  joined: ({ tableReference, tablePrimary, expression }) =>
    one(
      map(
        (left, _cross, _join, right) =>
          makeJoin("cross", left, right, null, right),
        tableReference,
        keyword("CROSS"),
        keyword("JOIN"),
        tablePrimary
      ),
      map(
        (left, _natural, kind, _join, right) =>
          makeJoin(kind, left, right, "natural", right),
        tableReference,
        keyword("NATURAL"),
        joinKind,
        keyword("JOIN"),
        tablePrimary
      ),
      map(
        (left, kind, _join, right, _on, condition) =>
          makeJoin(kind, left, right, condition, condition),
        tableReference,
        joinKind,
        keyword("JOIN"),
        tableReference,
        keyword("ON"),
        expression
      ),
      map(
        (left, kind, _join, right, _using, _open, columns, last) =>
          makeJoin(kind, left, right, columns, last),
        tableReference,
        joinKind,
        keyword("JOIN"),
        tableReference,
        keyword("USING"),
        symbol("("),
        names,
        symbol(")")
      )
    ),
  tableReference: ({ tablePrimary, joined }) =>
    one<TableReference>(tablePrimary, joined),

  select: ({ expression, tableReference }) =>
    map(
      (first, distinct, projections, from, where, groupBy, having) => ({
        type: "select",
        distinct: distinct?.text === "DISTINCT",
        projections,
        from,
        where,
        groupBy,
        having,
        ...cover(
          first,
          projections.at(-1),
          from.at(-1),
          where,
          groupBy.at(-1),
          having
        )
      }),
      keyword("SELECT", "a query"),
      quantifier,
      separatedBy1(
        one<Projection | Star>(
          map(
            (star) => ({
              type: "star",
              path: [],
              start: star.start,
              end: star.end
            }),
            symbol("*")
          ),
          map(
            (first, _dot, last) => ({
              type: "star",
              path: first.path,
              ...spanning(first, last)
            }),
            path("an expression"),
            symbol("."),
            symbol("*")
          ),
          map(
            (value, last) => ({
              type: "projection",
              expression: value,
              alias: last === null ? null : last.text,
              ...cover(value, last)
            }),
            expression,
            alias
          )
        ),
        comma
      ),
      optional(
        map(second, keyword("FROM"), separatedBy1(tableReference, comma)),
        []
      ),
      makeWhere(expression),
      optional(
        map(
          (_group, _by, items) => items,
          keyword("GROUP"),
          keyword("BY"),
          separatedBy1(expression, comma)
        ),
        []
      ),
      optional(map(second, keyword("HAVING"), expression), null)
    ),
  parens: ({ query }) =>
    map(
      (first, inner, last) => ({ ...inner, ...spanning(first, last) }),
      symbol("(", "a query"),
      query,
      symbol(")")
    ),
  queryOperand: ({ select, parens }) => one<QueryBody>(select, parens),
  // INTERSECT is tighter than UNION and EXCEPT. All of them are left associative.
  intersect: ({ intersect, queryOperand }) =>
    map(
      makeSetOperation,
      one<QueryBody>(queryOperand, intersect),
      keyword("INTERSECT"),
      quantifier,
      queryOperand
    ),
  union: ({ union, intersect, queryOperand }) =>
    map(
      makeSetOperation,
      one<QueryBody>(queryOperand, intersect, union),
      one(keyword("UNION"), keyword("EXCEPT")),
      quantifier,
      one<QueryBody>(queryOperand, intersect)
    ),
  orderBy: ({ expression }) =>
    map(
      (_order, _by, items) => items,
      keyword("ORDER"),
      keyword("BY"),
      separatedBy1(
        map(
          (value, direction, nulls) => ({
            expression: value,
            descending: direction?.text === "DESC",
            nulls: nulls === null ? null : nulls.value,
            ...cover(value, direction, nulls)
          }),
          expression,
          optional(one(keyword("ASC"), keyword("DESC")), null),
          optional(
            map(
              (_nulls, last) => last,
              word("NULLS"),
              one<NullsOrder>(
                map(
                  ({ start, end }) => ({ value: "first", start, end }),
                  word("FIRST")
                ),
                map(
                  ({ start, end }) => ({ value: "last", start, end }),
                  word("LAST")
                )
              )
            ),
            null
          )
        ),
        comma
      )
    ),
  tail: ({ orderBy, expression }) => {
    const offset = map(second, keyword("OFFSET"), expression);
    const limits = one<Limits>(
      map(
        (first, last) => ({ limit: first, offset: last }),
        map(second, keyword("LIMIT"), expression),
        optional(offset, null)
      ),
      map((last) => ({ limit: null, offset: last }), offset)
    );
    return one(
      map(makeTail, orderBy, optional(limits, { limit: null, offset: null })),
      map((limit) => makeTail([], limit), limits)
    );
  },
  withClause: ({ query }) =>
    map(
      (first, recursive, tables) => ({
        value: { recursive: isPresent(recursive), tables },
        ...cover(first, tables.at(-1))
      }),
      keyword("WITH", "a query"),
      optional(word("RECURSIVE"), null),
      separatedBy1(
        map(
          (first, columns, _as, _open, inner, last): CommonTable => ({
            name: first.text,
            columns,
            query: inner,
            ...spanning(first, last)
          }),
          name,
          optional(group(names), []),
          keyword("AS"),
          symbol("("),
          query,
          symbol(")")
        ),
        comma
      )
    ),
  bareQuery: ({ withClause, select, parens, intersect, union, tail }) =>
    one(
      map(
        makeQuery,
        withClause,
        one<QueryBody>(select, parens, intersect, union),
        optional(tail, emptyTail)
      ),
      map(
        (body, last) => makeQuery(null, body, last),
        one<QueryBody>(select, intersect, union),
        optional(tail, emptyTail)
      ),
      map((body, last) => makeQuery(null, body, last), parens, tail)
    ),
  query: ({ bareQuery, parens }) => one(bareQuery, parens)
});

const operandLevels = operators(language.primary, tightLevels);

const expressionLevels = operators(
  language.operand,
  looseLevels(language.predicate)
);

const { expression, query } = language;

const insert: TokenParser<Statement> = map(
  (first, _into, target, columns, source) => ({
    type: "insert",
    table: target.path,
    columns,
    source: source.value,
    ...spanning(first, source)
  }),
  keyword("INSERT", "a statement"),
  keyword("INTO"),
  path("a table"),
  optional(group(names), []),
  one<InsertSource>(
    map((value) => ({ value, start: value.start, end: value.end }), query),
    map(
      (first, rows) => ({
        value: rows.map((row) => row.items),
        ...cover(first, rows.at(-1))
      }),
      keyword("VALUES"),
      separatedBy1(
        map(
          (first, items, last) => ({ items, ...spanning(first, last) }),
          symbol("("),
          separatedBy1(expression, comma),
          symbol(")")
        ),
        comma
      )
    )
  )
);

const update: TokenParser<Update> = map(
  (first, target, _set, assignments, condition) => ({
    type: "update",
    table: target,
    assignments: assignments.map(({ column, value }) => ({ column, value })),
    where: condition,
    ...cover(first, assignments.at(-1)?.value, condition)
  }),
  keyword("UPDATE", "a statement"),
  table,
  keyword("SET"),
  separatedBy1(
    map(
      (column, _equals, value) => ({ column: column.text, value }),
      name,
      symbol("="),
      expression
    ),
    comma
  ),
  makeWhere(expression)
);

const deletion: TokenParser<Statement> = map(
  (first, _from, target, condition) => ({
    type: "delete",
    table: target,
    where: condition,
    ...cover(first, target, condition)
  }),
  keyword("DELETE", "a statement"),
  keyword("FROM"),
  table,
  makeWhere(expression)
);

const reference: TokenParser<Reference> = map(
  (_references, target, columns) => ({ table: target.path, columns }),
  keyword("REFERENCES"),
  path("a table"),
  optional(group(names), [])
);

const primaryKey = map(
  () => "primaryKey" as const,
  keyword("PRIMARY"),
  word("KEY")
);

const unique = map(() => "unique" as const, keyword("UNIQUE"));

const check = map(
  (_check, condition) => ({ type: "check" as const, expression: condition }),
  keyword("CHECK"),
  group(expression)
);

// `DEFAULT 1 NOT NULL` needs two tokens of lookahead in an LR parser, because NOT
// could be the start of `NOT IN`. Here, both possibilities are parsed until the
// second token decides.
const columnConstraint = one<ColumnConstraint>(
  map((type) => ({ type }), one<"primaryKey" | "unique">(primaryKey, unique)),
  map(() => ({ type: "notNull" }), keyword("NOT"), keyword("NULL")),
  map(() => ({ type: "null" }), keyword("NULL")),
  map(
    (_default, value) => ({ type: "default", expression: value }),
    keyword("DEFAULT"),
    expression
  ),
  check,
  map((target) => ({ type: "references", reference: target }), reference)
);

const definition = one<ColumnDefinition | TableConstraint>(
  map(
    (first, columnType, constraints) => ({
      type: "column",
      name: first.text,
      dataType: columnType,
      constraints,
      ...spanning(first, columnType)
    }),
    name,
    dataType,
    many(columnConstraint)
  ),
  map(
    (type, columns) => ({ type, columns }),
    one<"primaryKey" | "unique">(primaryKey, unique),
    group(names)
  ),
  map(
    (_foreign, _key, columns, target) => ({
      type: "foreignKey",
      columns,
      reference: target
    }),
    keyword("FOREIGN"),
    word("KEY"),
    group(names),
    reference
  ),
  check
);

const createTable: TokenParser<CreateTable> = map(
  (first, _table, ifNotExists, target, _open, definitions, last) => ({
    type: "createTable",
    ifNotExists,
    table: target.path,
    definitions,
    ...spanning(first, last)
  }),
  keyword("CREATE", "a statement"),
  keyword("TABLE"),
  optional(
    map(() => true, word("IF"), keyword("NOT"), keyword("EXISTS")),
    false
  ),
  path("a table"),
  symbol("("),
  separatedBy1(definition, comma),
  symbol(")")
);

const statement = one<Statement>(query, insert, update, deletion, createTable);

const script: TokenParser<Statement[]> = optional(
  map(
    (statements, _last) => statements,
    separatedBy1(statement, symbol(";")),
    optional(symbol(";"), null)
  ),
  []
);

/** Parses any number of statements, which are separated by semicolons. */
const parseSQL = (input: string): SourceOutcome<Statement[]> =>
  parseSource(rules, script, input);

export { rules, script, parseSQL };
