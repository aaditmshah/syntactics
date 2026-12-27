import type { CExpression, CStatement, Declaration } from "./c-typedef";
import { parseC } from "./c-typedef";

const variable = (name: string): CExpression => ({ type: "variable", name });

const number = (value: number): CExpression => ({ type: "number", value });

const binary = (
  left: CExpression,
  operator: string,
  right: CExpression
): CExpression => ({ type: "binary", operator, left, right });

const evaluate = (value: CExpression): CStatement => ({
  type: "expression",
  value
});

const name = (
  text: string,
  pointers = 0,
  initializer: CExpression | null = null
): Declaration => ({ name: text, pointers, initializer });

const declare = (
  specifier: string,
  ...declarations: Declaration[]
): CStatement => ({ type: "declaration", specifier, declarations });

const typedef = (
  specifier: string,
  ...declarations: Declaration[]
): CStatement => ({ type: "typedef", specifier, declarations });

const block = (...body: CStatement[]): CStatement => ({ type: "block", body });

// One value, i.e. there's never any ambiguity left.
const accept = (...statements: CStatement[]) => ({
  success: true,
  values: [statements]
});

const product = evaluate(binary(variable("T"), "*", variable("x")));

const pointer = declare("T", name("x", 1));

describe("c typedef names", () => {
  it("should multiply or declare depending on what came before", () => {
    expect.assertions(3);
    expect(parseC("T * x;")).toStrictEqual(accept(product));
    expect(parseC("typedef int T; T * x;")).toStrictEqual(
      accept(typedef("int", name("T")), pointer)
    );
    expect(parseC("T * x; typedef int T; T * x;")).toStrictEqual(
      accept(product, typedef("int", name("T")), pointer)
    );
  });

  it("should let a variable hide a type until the end of its block", () => {
    expect.assertions(1);
    expect(
      parseC("typedef int T; { T * x; T T; T * x; } T * x;")
    ).toStrictEqual(
      accept(
        typedef("int", name("T")),
        block(pointer, declare("T", name("T")), product),
        pointer
      )
    );
  });

  it("should forget the types of a block after it", () => {
    expect.assertions(1);
    expect(parseC("{ typedef char T; T * x; {} } T * x;")).toStrictEqual(
      accept(block(typedef("char", name("T")), pointer, block()), product)
    );
  });

  it("should declare every name before the initializer after it", () => {
    expect.assertions(2);
    // The second T is already a variable, so this subtracts instead of casting.
    expect(parseC("typedef int T; T T = (T) - 1, y = (T) - 2;")).toStrictEqual(
      accept(
        typedef("int", name("T")),
        declare(
          "T",
          name("T", 0, binary(variable("T"), "-", number(1))),
          name("y", 0, binary(variable("T"), "-", number(2)))
        )
      )
    );
    expect(parseC("typedef int T, *U; U u; T t;")).toStrictEqual(
      accept(
        typedef("int", name("T"), name("U", 1)),
        declare("U", name("u")),
        declare("T", name("t"))
      )
    );
  });

  it("should distinguish casts from subtractions and calls", () => {
    expect.assertions(2);
    expect(parseC("(T) - x; (T)(x);")).toStrictEqual(
      accept(
        evaluate(binary(variable("T"), "-", variable("x"))),
        evaluate({
          type: "call",
          callee: variable("T"),
          parameters: [variable("x")]
        })
      )
    );
    const to = { specifier: "T", pointers: 0 };
    expect(parseC("typedef int T; (T) - x; (T)(x);")).toStrictEqual(
      accept(
        typedef("int", name("T")),
        evaluate({
          type: "cast",
          to,
          operand: { type: "unary", operator: "-", operand: variable("x") }
        }),
        evaluate({ type: "cast", to, operand: variable("x") })
      )
    );
  });

  it("should parse casts to pointers", () => {
    expect.assertions(1);
    expect(parseC("(int**) p;")).toStrictEqual(
      accept(
        evaluate({
          type: "cast",
          to: { specifier: "int", pointers: 2 },
          operand: variable("p")
        })
      )
    );
  });

  it("should distinguish declarations from calls", () => {
    expect.assertions(2);
    expect(parseC("T(x);")).toStrictEqual(
      accept(
        evaluate({
          type: "call",
          callee: variable("T"),
          parameters: [variable("x")]
        })
      )
    );
    expect(parseC("typedef int T; T(x);")).toStrictEqual(
      accept(typedef("int", name("T")), declare("T", name("x")))
    );
  });

  it("should parse the operators of expressions", () => {
    expect.assertions(1);
    expect(parseC("a = b = *p + &q / 10;")).toStrictEqual(
      accept(
        evaluate(
          binary(
            variable("a"),
            "=",
            binary(
              variable("b"),
              "=",
              binary(
                { type: "unary", operator: "*", operand: variable("p") },
                "+",
                binary(
                  { type: "unary", operator: "&", operand: variable("q") },
                  "/",
                  number(10)
                )
              )
            )
          )
        )
      )
    );
  });

  it.each([
    ["a type used as a variable", "typedef int T; x = T;", "rejected", 19],
    ["a variable used as a type", "T x;", "rejected", 2],
    ["a hidden type", "typedef int T; int T; T x;", "rejected", 24],
    ["a type after its block", "{ typedef int T; } T x;", "rejected", 21],
    ["an unknown character", "a = $;", "rejected", 4],
    ["a missing semicolon", "typedef int T", "incomplete", 13],
    ["an initialized typedef", "typedef int T = 1;", "rejected", 14]
  ])("should reject %s", (_, input, reason, index) => {
    expect.assertions(1);
    expect(parseC(input)).toMatchObject({ success: false, reason, index });
  });
});
