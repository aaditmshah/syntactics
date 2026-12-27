import fc from "fast-check";
import type { Expression, Statement } from "./indentation";
import { parseProgram } from "./indentation";

const name = (value: string): Expression => ({ type: "name", name: value });

const number = (value: number): Expression => ({ type: "number", value });

const pass: Statement = { type: "pass" };

const when = (
  condition: string,
  body: Statement[],
  otherwise: Statement[] | null = null
): Statement => ({
  type: "if",
  clauses: [{ condition: name(condition), body }],
  otherwise
});

const accept = (...statements: Statement[]) => ({
  success: true,
  values: [statements]
});

/** Prints statements, taking the width of every new block from a list. */
const print = (
  statements: Statement[],
  indent: string,
  widths: number[]
): string => {
  const [width = 1, ...rest] = widths;
  const nested = (body: Statement[]) =>
    `:\n${print(body, indent + " ".repeat(width), rest)}`;
  const show = (statement: Statement): string => {
    if (statement.type === "while") return `while x${nested(statement.body)}`;
    if (statement.type !== "if") return "pass\n";
    const clauses = statement.clauses.map(({ body }) => `if x${nested(body)}`);
    return (
      clauses.join(`${indent}el`) +
      (statement.otherwise === null
        ? ""
        : `${indent}else${nested(statement.otherwise)}`)
    );
  };
  return statements.map((statement) => indent + show(statement)).join("");
};

const { program: programs } = fc.letrec<{
  program: Statement[];
  statement: Statement;
}>((tie) => ({
  program: fc.array(tie("statement"), { minLength: 1, maxLength: 3 }),
  statement: fc.oneof(
    { maxDepth: 4 },
    fc.constant(pass),
    fc.record<Statement & { type: "while" }>({
      type: fc.constant("while"),
      condition: fc.constant(name("x")),
      body: tie("program")
    }),
    fc.record<Statement & { type: "if" }>({
      type: fc.constant("if"),
      clauses: fc.array(
        fc.record({ condition: fc.constant(name("x")), body: tie("program") }),
        { minLength: 1, maxLength: 2 }
      ),
      otherwise: fc.option(tie("program"))
    })
  )
}));

describe("indentation", () => {
  it("should parse a program", () => {
    expect.assertions(1);
    const input = `# Computes a factorial.

def factorial(n):
    result = 1
    while n > 1:   # a comment

  # a comment with a strange indentation
        result = result * n
        n = n - 1
    return result

print(factorial(5), -2 * (3 + 4))
`;
    expect(parseProgram(input)).toStrictEqual(
      accept(
        {
          type: "def",
          name: "factorial",
          parameters: ["n"],
          body: [
            { type: "assign", target: "result", value: number(1) },
            {
              type: "while",
              condition: {
                type: "binary",
                operator: ">",
                left: name("n"),
                right: number(1)
              },
              body: [
                {
                  type: "assign",
                  target: "result",
                  value: {
                    type: "binary",
                    operator: "*",
                    left: name("result"),
                    right: name("n")
                  }
                },
                {
                  type: "assign",
                  target: "n",
                  value: {
                    type: "binary",
                    operator: "-",
                    left: name("n"),
                    right: number(1)
                  }
                }
              ]
            },
            { type: "return", value: name("result") }
          ]
        },
        {
          type: "expression",
          value: {
            type: "call",
            callee: name("print"),
            parameters: [
              {
                type: "call",
                callee: name("factorial"),
                parameters: [number(5)]
              },
              {
                type: "binary",
                operator: "*",
                left: { type: "negate", operand: number(2) },
                right: {
                  type: "binary",
                  operator: "+",
                  left: number(3),
                  right: number(4)
                }
              }
            ]
          }
        }
      )
    );
  });

  it("should attach an else to the if with the same indentation", () => {
    expect.assertions(2);
    expect(
      parseProgram("if a:\n  if b:\n    pass\n  else:\n    pass")
    ).toStrictEqual(accept(when("a", [when("b", [pass], [pass])])));
    expect(
      parseProgram("if a:\n  if b:\n    pass\nelse:\n  pass")
    ).toStrictEqual(accept(when("a", [when("b", [pass])], [pass])));
  });

  it("should let every block choose its own indentation", () => {
    expect.assertions(1);
    expect(
      parseProgram("if a:\n   pass\nelif b:\n pass\nelse: return")
    ).toStrictEqual(
      accept({
        type: "if",
        clauses: [
          { condition: name("a"), body: [pass] },
          { condition: name("b"), body: [pass] }
        ],
        otherwise: [{ type: "return", value: null }]
      })
    );
  });

  it("should accept programs without statements", () => {
    expect.assertions(4);
    expect(parseProgram("")).toStrictEqual(accept());
    expect(parseProgram("\n  \n")).toStrictEqual(accept());
    expect(parseProgram("  # nothing")).toStrictEqual(accept());
    expect(parseProgram("pass # last\n  \n # end")).toStrictEqual(accept(pass));
  });

  // Extra spaces are only wrong if there's a statement after them, because they
  // could also belong to a blank line. Hence, the statement is reported.
  it.each([
    ["an indented first line", " pass", 1],
    ["an unexpected indentation", "pass\n  pass", 7],
    ["a dedent to an unknown level", "if a:\n    pass\n  pass", 17],
    ["a missing block", "if a:\npass", 6],
    ["a block which isn't deeper", "if a:\n  if b:\n  pass", 16],
    ["a tab", "if a:\n\tpass", 6],
    ["a reserved name", "while = 1", 6],
    ["comparisons in a chain", "a < b < c", 6]
  ])("should reject %s", (_, input, index) => {
    expect.assertions(1);
    expect(parseProgram(input)).toMatchObject({ reason: "rejected", index });
  });

  it("should explain that a block is missing", () => {
    expect.assertions(1);
    expect(parseProgram("if a:\npass")).toHaveProperty(
      "errors",
      expect.arrayContaining([{ expected: "an indented block", received: "p" }])
    );
  });

  it("should parse what was printed with any indentation", () => {
    expect.assertions(100);
    fc.assert(
      fc.property(
        programs,
        fc.array(fc.integer({ min: 1, max: 5 }), { maxLength: 6 }),
        (statements, widths) => {
          expect(parseProgram(print(statements, "", widths))).toStrictEqual(
            accept(...statements)
          );
        }
      ),
      { numRuns: 100 }
    );
  });
});
