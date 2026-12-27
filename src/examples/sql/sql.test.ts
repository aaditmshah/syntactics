import type { Span } from "../source";
import type {
  Expression,
  Query,
  QueryBody,
  Statement,
  TableReference
} from "./ast";
import { parseSQL } from "./parser";

const parens = (...parts: (string | false)[]) =>
  `(${parts.filter((part) => part !== false && part !== "").join(" ")})`;

const formatType = (name: string, parameters: number[]) =>
  parameters.length === 0 ? name : `${name}(${parameters.join(", ")})`;

/** Formats a syntax tree as SQL with every parenthesis. */
const formatExpression = (expression: Expression): string => {
  switch (expression.type) {
    case "literal":
      return typeof expression.value === "string"
        ? `'${expression.value.replaceAll("'", "''")}'`
        : String(expression.value).toUpperCase();
    case "column":
      return expression.path.join(".");
    case "unary":
      return parens(expression.operator, formatExpression(expression.operand));
    case "binary":
      return parens(
        formatExpression(expression.left),
        expression.operator,
        formatExpression(expression.right)
      );
    case "isNull":
      return parens(
        formatExpression(expression.operand),
        "IS",
        expression.negated && "NOT",
        "NULL"
      );
    case "between":
      return parens(
        formatExpression(expression.operand),
        expression.negated && "NOT",
        "BETWEEN",
        formatExpression(expression.low),
        "AND",
        formatExpression(expression.high)
      );
    case "like":
      return parens(
        formatExpression(expression.operand),
        expression.negated && "NOT",
        "LIKE",
        formatExpression(expression.pattern),
        expression.escape !== null &&
          `ESCAPE ${formatExpression(expression.escape)}`
      );
    case "in":
      return parens(
        formatExpression(expression.operand),
        expression.negated && "NOT",
        "IN",
        Array.isArray(expression.options)
          ? `(${formatAll(expression.options)})`
          : `(${formatQuery(expression.options)})`
      );
    case "exists":
      return `EXISTS (${formatQuery(expression.query)})`;
    case "subquery":
      return `(${formatQuery(expression.query)})`;
    case "case":
      return [
        "CASE",
        ...(expression.subject === null
          ? []
          : [formatExpression(expression.subject)]),
        ...expression.branches.map(
          (branch) =>
            `WHEN ${formatExpression(branch.test)} THEN ${formatExpression(
              branch.result
            )}`
        ),
        ...(expression.otherwise === null
          ? []
          : [`ELSE ${formatExpression(expression.otherwise)}`]),
        "END"
      ].join(" ");
    case "call":
      return `${expression.name}(${expression.distinct ? "DISTINCT " : ""}${
        expression.arguments === "*" ? "*" : formatAll(expression.arguments)
      })`;
    default:
      return `CAST(${formatExpression(expression.operand)} AS ${formatType(
        expression.to.name,
        expression.to.parameters
      )})`;
  }
};

function formatAll(expressions: Expression[]): string {
  return expressions.map((item) => formatExpression(item)).join(", ");
}

const formatTable = (table: TableReference): string => {
  switch (table.type) {
    case "table":
      return table.alias === null
        ? table.path.join(".")
        : `${table.path.join(".")} AS ${table.alias}`;
    case "derived":
      return `(${formatQuery(table.query)}) AS ${table.alias}`;
    default: {
      const { kind, condition } = table;
      const kindName = kind.toUpperCase();
      const right = formatTable(table.right);
      const left = formatTable(table.left);
      if (condition === null) return parens(left, "CROSS JOIN", right);
      if (condition === "natural")
        return parens(left, "NATURAL", kindName, "JOIN", right);
      return parens(
        left,
        kindName,
        "JOIN",
        right,
        Array.isArray(condition)
          ? `USING (${condition.join(", ")})`
          : `ON ${formatExpression(condition)}`
      );
    }
  }
};

const clause = (name: string, items: string[]): string[] =>
  items.length === 0 ? [] : [`${name} ${items.join(", ")}`];

const optionalClause = (name: string, expression: Expression | null) =>
  clause(name, expression === null ? [] : [formatExpression(expression)]);

const formatBody = (body: QueryBody): string => {
  switch (body.type) {
    case "query":
      return `(${formatQuery(body)})`;
    case "set":
      return [
        formatBody(body.left),
        body.operator.toUpperCase() + (body.all ? " ALL" : ""),
        formatBody(body.right)
      ].join(" ");
    default:
      return [
        body.distinct ? "SELECT DISTINCT" : "SELECT",
        body.projections
          .map((item) => {
            if (item.type === "star") return [...item.path, "*"].join(".");
            const value = formatExpression(item.expression);
            return item.alias === null ? value : `${value} AS ${item.alias}`;
          })
          .join(", "),
        ...clause(
          "FROM",
          body.from.map((table) => formatTable(table))
        ),
        ...optionalClause("WHERE", body.where),
        ...clause(
          "GROUP BY",
          body.groupBy.map((item) => formatExpression(item))
        ),
        ...optionalClause("HAVING", body.having)
      ].join(" ");
  }
};

function formatQuery(query: Query): string {
  const tables = (query.with?.tables ?? []).map(
    ({ name, columns, query: inner }) =>
      `${name}${
        columns.length === 0 ? "" : ` (${columns.join(", ")})`
      } AS (${formatQuery(inner)})`
  );
  return [
    ...clause(
      query.with?.recursive ?? false ? "WITH RECURSIVE" : "WITH",
      tables
    ),
    formatBody(query.body),
    ...clause(
      "ORDER BY",
      query.orderBy.map(
        ({ expression, descending, nulls }) =>
          formatExpression(expression) +
          (descending ? " DESC" : "") +
          (nulls === null ? "" : ` NULLS ${nulls.toUpperCase()}`)
      )
    ),
    ...optionalClause("LIMIT", query.limit),
    ...optionalClause("OFFSET", query.offset)
  ].join(" ");
}

/** Every parse of the input. An unambiguous input has exactly one. */
const parses = (input: string): Statement[][] => {
  const outcome = parseSQL(input);
  return outcome.success ? outcome.values : [];
};

const explain = (input: string): string | null => {
  const outcome = parseSQL(input);
  return outcome.success ? null : outcome.error.message;
};

/** Shows how the set operations of a query are nested. */
const shape = (body: QueryBody | Statement): string => {
  if (body.type === "query") return `(${shape(body.body)})`;
  if (body.type !== "set") return "?";
  const { operator, all, left, right } = body;
  return `[${shape(left)} ${operator}${all ? " all" : ""} ${shape(right)}]`;
};

const isSpan = (value: unknown): value is Span =>
  typeof value === "object" && value !== null && "start" in value;

/** The text of every node, the outermost first. */
const slice = (input: string): string[] => {
  const slices: string[] = [];
  JSON.stringify(parses(input), (_key, item: unknown) => {
    if (isSpan(item)) slices.push(input.slice(item.start, item.end));
    return item;
  });
  return slices;
};

const formats = (input: string): string[] =>
  parses(input).map((statements) =>
    statements
      .map((statement) =>
        statement.type === "query" ? formatQuery(statement) : statement.type
      )
      .join("; ")
  );

/** Removes the positions, which most of the tests don't care about. */
const strip = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (key, item: unknown) =>
      key === "start" || key === "end" ? undefined : item
    )
  );

describe("sql expressions", () => {
  it.each([
    ["a OR b AND NOT c = d", "(a OR (b AND (NOT (c = d))))"],
    ["NOT NOT a IS NULL", "(NOT (NOT (a IS NULL)))"],
    ["a - b - c * -d", "((a - b) - (c * (- d)))"],
    ["a || b + 1 <> c", "((a || (b + 1)) <> c)"],
    ["a != b", "(a <> b)"],
    ["(a OR b) AND c", "((a OR b) AND c)"],
    // The first AND belongs to BETWEEN.
    [
      "a BETWEEN 1 AND 2 AND b NOT BETWEEN c + 1 AND d AND e",
      "(((a BETWEEN 1 AND 2) AND (b NOT BETWEEN (c + 1) AND d)) AND e)"
    ],
    [
      "a LIKE 'x!%%' ESCAPE '!' OR a NOT LIKE b || '%'",
      "((a LIKE 'x!%%' ESCAPE '!') OR (a NOT LIKE (b || '%')))"
    ],
    ["a = b IS NOT NULL", "((a = b) IS NOT NULL)"],
    ["a IN (1, 2) AND b NOT IN (3)", "((a IN (1, 2)) AND (b NOT IN (3)))"],
    ["now() - count(*) + sum(ALL a)", "((now() - count(*)) + sum(a))"],
    ["count(DISTINCT a.b, c)", "count(DISTINCT a.b, c)"],
    ["CAST(a + 1 AS decimal(10, 2))", "CAST((a + 1) AS decimal(10, 2))"],
    ["DATE '2020-01-01'", "CAST('2020-01-01' AS DATE)"],
    [
      "CASE WHEN a THEN b WHEN c THEN d END",
      "CASE WHEN a THEN b WHEN c THEN d END"
    ],
    [
      "CASE a WHEN 1 THEN CASE b WHEN 2 THEN 3 END ELSE 4 END",
      "CASE a WHEN 1 THEN CASE b WHEN 2 THEN 3 END ELSE 4 END"
    ],
    ["'it''s' || '' || '''' || TRUE", "((('it''s' || '') || '''') || TRUE)"],
    [".5 + 1e3 + 1.5E-1", "((0.5 + 1000) + 0.15)"]
  ])("should parse %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(formats(`SELECT ${input}`)).toStrictEqual([`SELECT ${output}`]);
  });

  // Parentheses can belong to a query, an expression, a list or a join. Many SQL
  // grammars are ambiguous here.
  it.each([
    ["SELECT ((SELECT 1))", "SELECT (SELECT 1)"],
    ["SELECT (((SELECT 1)) + 1)", "SELECT ((SELECT 1) + 1)"],
    ["SELECT ((SELECT 1) LIMIT 1)", "SELECT ((SELECT 1) LIMIT 1)"],
    [
      "SELECT ((SELECT 1) UNION (SELECT 2))",
      "SELECT ((SELECT 1) UNION (SELECT 2))"
    ],
    ["SELECT a IN (SELECT 1)", "SELECT (a IN (SELECT 1))"],
    ["SELECT a IN ((SELECT 1))", "SELECT (a IN ((SELECT 1)))"],
    ["SELECT a IN ((SELECT 1), 2)", "SELECT (a IN ((SELECT 1), 2))"],
    ["SELECT EXISTS ((SELECT 1))", "SELECT EXISTS (SELECT 1)"],
    ["((SELECT 1))", "SELECT 1"]
  ])("should parse the parentheses of %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(formats(input)).toStrictEqual([output]);
  });
});

describe("sql queries", () => {
  it.each([
    ["*, t.*, s.t.*, a b, a AS c", "*, t.*, s.t.*, a AS b, a AS c"],
    ['"a ""b""" AS "Select"', 'a "b" AS Select'],
    ["DISTINCT first, last AS nulls", "DISTINCT first, last AS nulls"],
    ["ALL a FROM t", "a FROM t"],
    ["a FROM s.t x, u AS y, v", "a FROM s.t AS x, u AS y, v"],
    ["a FROM (SELECT 1) x", "a FROM (SELECT 1) AS x"],
    [
      "a FROM ((SELECT 1) UNION (SELECT 2)) AS x",
      "a FROM ((SELECT 1) UNION (SELECT 2)) AS x"
    ]
  ])("should parse SELECT %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(formats(`SELECT ${input}`)).toStrictEqual([`SELECT ${output}`]);
  });

  it.each([
    [
      "a JOIN b ON p LEFT JOIN c ON q",
      "((a INNER JOIN b ON p) LEFT JOIN c ON q)"
    ],
    [
      "a JOIN b LEFT OUTER JOIN c ON p ON q",
      "(a INNER JOIN (b LEFT JOIN c ON p) ON q)"
    ],
    ["a CROSS JOIN b CROSS JOIN c", "((a CROSS JOIN b) CROSS JOIN c)"],
    [
      "a CROSS JOIN b INNER JOIN c CROSS JOIN d ON p",
      "((a CROSS JOIN b) INNER JOIN (c CROSS JOIN d) ON p)"
    ],
    [
      "a NATURAL JOIN b NATURAL FULL JOIN c",
      "((a NATURAL INNER JOIN b) NATURAL FULL JOIN c)"
    ],
    [
      "a x RIGHT JOIN ((b JOIN c USING (d, e))) USING (f)",
      "(a AS x RIGHT JOIN (b INNER JOIN c USING (d, e)) USING (f))"
    ],
    ["((SELECT 1) x CROSS JOIN y)", "((SELECT 1) AS x CROSS JOIN y)"]
  ])("should parse the join %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(formats(`SELECT * FROM ${input}`)).toStrictEqual([
      `SELECT * FROM ${output}`
    ]);
  });

  it("should respect the precedence of set operations", () => {
    expect.assertions(1);
    const shapes = [
      "SELECT 1 UNION SELECT 2 INTERSECT SELECT 3 EXCEPT SELECT 4",
      "SELECT 1 INTERSECT ALL SELECT 2 INTERSECT SELECT 3 UNION ALL SELECT 4",
      "(SELECT 1 UNION DISTINCT SELECT 2) INTERSECT ((SELECT 3))",
      "SELECT 1 EXCEPT (SELECT 2 EXCEPT SELECT 3)"
    ].map((input) =>
      parses(input).map((statements) => statements.map((item) => shape(item)))
    );
    expect(shapes).toStrictEqual([
      [["([[? union [? intersect ?]] except ?])"]],
      [["([[[? intersect all ?] intersect ?] union all ?])"]],
      [["([([? union ?]) intersect (?)])"]],
      [["([? except ([? except ?])])"]]
    ]);
  });

  it.each([
    [
      "a realistic report",
      `
      /* The best customers of every region,
       * without the ones who complained. **/
      WITH RECURSIVE regions (id, name) AS (
        SELECT id, name FROM region WHERE parent IS NULL -- the roots
        UNION ALL
        SELECT r.id, r.name FROM region r JOIN regions p ON r.parent = p.id
      ),
      totals AS (
        SELECT o.customer_id, sum(o.quantity * o.price) AS total
        FROM orders o
        WHERE o.date BETWEEN DATE '2020-01-01' AND DATE '2020-12-31'
          AND o.status NOT IN ('cancelled', 'refunded')
        GROUP BY o.customer_id
        HAVING sum(o.quantity * o.price) > 1000
      )
      SELECT c.name, r.name region,
             CASE WHEN t.total > 1e4 THEN 'gold' ELSE 'silver' END AS level
      FROM customers c
        INNER JOIN totals t ON t.customer_id = c.id
        LEFT JOIN regions r ON r.id = c.region_id
      WHERE NOT EXISTS (SELECT * FROM complaints WHERE customer_id = c.id)
        AND (c.name LIKE 'A%' OR c.email IS NOT NULL)
      ORDER BY t.total DESC NULLS LAST, c.name ASC NULLS FIRST, 1
      LIMIT 10 OFFSET 5 * 2;
      `,
      [
        "WITH RECURSIVE regions (id, name) AS (SELECT id, name FROM region WHERE (parent IS NULL) UNION ALL SELECT r.id, r.name FROM (region AS r INNER JOIN regions AS p ON (r.parent = p.id))),",
        "totals AS (SELECT o.customer_id, sum((o.quantity * o.price)) AS total FROM orders AS o WHERE ((o.date BETWEEN CAST('2020-01-01' AS DATE) AND CAST('2020-12-31' AS DATE)) AND (o.status NOT IN ('cancelled', 'refunded'))) GROUP BY o.customer_id HAVING (sum((o.quantity * o.price)) > 1000))",
        "SELECT c.name, r.name AS region, CASE WHEN (t.total > 10000) THEN 'gold' ELSE 'silver' END AS level",
        "FROM ((customers AS c INNER JOIN totals AS t ON (t.customer_id = c.id)) LEFT JOIN regions AS r ON (r.id = c.region_id))",
        "WHERE ((NOT EXISTS (SELECT * FROM complaints WHERE (customer_id = c.id))) AND ((c.name LIKE 'A%') OR (c.email IS NOT NULL)))",
        "ORDER BY t.total DESC NULLS LAST, c.name NULLS FIRST, 1 LIMIT 10 OFFSET (5 * 2)"
      ].join(" ")
    ],
    [
      "clauses after parentheses",
      `
      WITH recursive AS (SELECT 1) (SELECT 2) ORDER BY 1;
      (SELECT 1 LIMIT 1) OFFSET 2;
      SELECT a, b FROM t GROUP BY a, b
      `,
      "WITH recursive AS (SELECT 1) (SELECT 2) ORDER BY 1; (SELECT 1 LIMIT 1) OFFSET 2; SELECT a, b FROM t GROUP BY a, b"
    ]
  ])("should parse %s in only one way", (_name, input, output) => {
    expect.assertions(2);
    expect(formats(input)).toStrictEqual([output]);
    // The parentheses don't change the meaning.
    expect(formats(output)).toStrictEqual([output]);
  });

  it("should record the position of every node", () => {
    expect.assertions(1);
    const input = "SELECT f(a) AS b,\n  x.* FROM t u WHERE c IN (1)\nLIMIT 2";
    expect(slice(input)).toStrictEqual([
      input,
      input.slice(0, -8),
      "f(a) AS b",
      "f(a)",
      "a",
      "x.*",
      "t u",
      "c IN (1)",
      "c",
      "1",
      "2"
    ]);
  });
});

const column = (...path: string[]) => ({ type: "column", path });
const literal = (value: unknown) => ({ type: "literal", value });
const binary = (operator: string, left: unknown, right: unknown) => ({
  type: "binary",
  operator,
  left,
  right
});
const definition = (
  name: string,
  type: string,
  parameters: number[],
  ...constraints: unknown[]
) => ({
  type: "column",
  name,
  dataType: { name: type, parameters },
  constraints
});

describe("sql statements", () => {
  it("should parse changes of the data in only one way", () => {
    expect.assertions(1);
    const input = `
      INSERT INTO s.t (a, b) VALUES (1, 'x'), (NULL, 'y');
      INSERT INTO t (SELECT 1);
      UPDATE t AS x SET a = a + 1, b = c = d WHERE x.id = 1;
      UPDATE t SET a = 1;
      DELETE FROM t WHERE a;
      DELETE FROM t;
    `;
    const t = { type: "table", path: ["t"], alias: null };
    expect(strip(parses(input))).toMatchObject([
      [
        {
          type: "insert",
          table: ["s", "t"],
          columns: ["a", "b"],
          source: [
            [literal(1), literal("x")],
            [literal(null), literal("y")]
          ]
        },
        {
          type: "insert",
          table: ["t"],
          columns: [],
          source: { type: "query" }
        },
        {
          type: "update",
          table: { ...t, alias: "x" },
          assignments: [
            { column: "a", value: binary("+", column("a"), literal(1)) },
            { column: "b", value: binary("=", column("c"), column("d")) }
          ],
          where: binary("=", column("x", "id"), literal(1))
        },
        { type: "update", assignments: [{ column: "a" }], where: null },
        { type: "delete", table: t, where: column("a") },
        { type: "delete", table: t, where: null }
      ]
    ]);
  });

  it("should parse the definition of a table in only one way", () => {
    expect.assertions(2);
    const input = `
      CREATE TABLE IF NOT EXISTS shop.orders (
        id INTEGER PRIMARY KEY,
        code VARCHAR(20) DEFAULT 'a' || 'b' NOT NULL UNIQUE,
        note TEXT NULL,
        price DECIMAL(10, 2) CHECK (price >= 0),
        customer INTEGER REFERENCES customers (id),
        PRIMARY KEY (id, code),
        UNIQUE (note),
        CHECK (price BETWEEN 1 AND 2 AND id > 0),
        FOREIGN KEY (customer) REFERENCES customers
      )`;
    expect(strip(parses(input))).toMatchObject([
      [
        {
          type: "createTable",
          ifNotExists: true,
          table: ["shop", "orders"],
          definitions: [
            definition("id", "INTEGER", [], { type: "primaryKey" }),
            definition(
              "code",
              "VARCHAR",
              [20],
              { type: "default", expression: { operator: "||" } },
              { type: "notNull" },
              { type: "unique" }
            ),
            definition("note", "TEXT", [], { type: "null" }),
            definition("price", "DECIMAL", [10, 2], {
              type: "check",
              expression: { operator: ">=" }
            }),
            definition("customer", "INTEGER", [], {
              type: "references",
              reference: { table: ["customers"], columns: ["id"] }
            }),
            { type: "primaryKey", columns: ["id", "code"] },
            { type: "unique", columns: ["note"] },
            { type: "check", expression: { operator: "AND" } },
            {
              type: "foreignKey",
              columns: ["customer"],
              reference: { table: ["customers"], columns: [] }
            }
          ]
        }
      ]
    ]);
    // Here, IF is the name of the table.
    expect(strip(parses("CREATE TABLE if (key INT)"))).toStrictEqual([
      [
        {
          type: "createTable",
          ifNotExists: false,
          table: ["if"],
          definitions: [definition("key", "INT", [])]
        }
      ]
    ]);
  });

  it("should accept an empty script", () => {
    expect.assertions(1);
    expect(parses(" -- nothing")).toStrictEqual([[]]);
  });
});

describe("sql errors", () => {
  it.each([
    ["SELECT a FROM", "1:14: expected a table, received end of input"],
    [
      "SELECT a,\n  FROM t",
      '2:3: expected "*" or an expression, received "FROM"'
    ],
    [
      "SELECT a b c FROM t",
      '1:12: expected ",", ";", end of input, "ORDER", "LIMIT", "OFFSET", "UNION", "EXCEPT", "INTERSECT", "HAVING", "GROUP", "WHERE", or "FROM", received "c"'
    ],
    ["SELECT 1 ORDER 2", '1:16: expected "BY", received "2"'],
    [
      "SELECT 1 FROM a LEFT b",
      '1:22: expected "JOIN" or "OUTER", received "b"'
    ],
    [
      "SELECT CASE END",
      '1:13: expected "WHEN" or an expression, received "END"'
    ],
    [
      "SELECT a WHERE b BETWEEN 1 OR 2",
      '1:28: expected an operator or "AND", received "OR"'
    ],
    [
      "SELECT count(* )\nFROM (SELECT 1)",
      '2:16: expected a name or "AS", received end of input'
    ],
    ["UPDATE t a = 1", '1:12: expected "SET", received "="'],
    [
      "CREATE TABLE t ()",
      '1:17: expected a name, "PRIMARY", "UNIQUE", "FOREIGN", or "CHECK", received ")"'
    ],
    ["DELETE t", '1:8: expected "FROM", received "t"'],
    [
      "SELECT 1;;",
      '1:10: expected a query, a statement, or end of input, received ";"'
    ],
    [
      "SELECT 'it''s",
      '1:14: expected a character or "\'", received end of input'
    ],
    ["SELECT a\nFROM #t", '2:6: expected a token, received "#"']
  ])("should explain the error in %s", (input, message) => {
    expect.assertions(1);
    expect(explain(input)).toBe(message);
  });

  it.each([
    // Comparisons aren't associative.
    ["SELECT a = b = c", "1:14"],
    ["SELECT a < b < c", "1:14"],
    // An unparenthesized query can't have its own ORDER BY.
    ["SELECT 1 ORDER BY 1 UNION SELECT 2", "1:21"],
    ["SELECT * FROM a JOIN b", "1:23"],
    ["SELECT * FROM (a)", "1:17"],
    ["SELECT a FROM t WHERE", "1:22"],
    ["SELECT (1, 2)", "1:10"],
    ["SELECT f(*, 1)", "1:11"],
    ["INSERT INTO t VALUES ()", "1:23"],
    ["SELECT select", "1:8"]
  ])("should reject %s", (input, position) => {
    expect.assertions(1);
    expect(explain(input)?.split(": ")[0]).toBe(position);
  });
});
