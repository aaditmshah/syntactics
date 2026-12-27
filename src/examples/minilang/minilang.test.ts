import type { Expression, Statement } from "./ast";
import { run } from "./interpreter";
import { parseProgram } from "./parser";

/** Formats a syntax tree with every parenthesis and without positions. */
const formatExpression = (expression: Expression): string => {
  switch (expression.type) {
    case "literal":
      return JSON.stringify(expression.value);
    case "name":
      return expression.name;
    case "array":
      return `[${expression.items
        .map((item) => formatExpression(item))
        .join(" ")}]`;
    case "object":
      return `{${expression.properties
        .map(({ key, value }) => `${key}:${formatExpression(value)}`)
        .join(" ")}}`;
    case "function":
      return `(${expression.parameters.join(" ")} => ${formatStatement(
        expression.body
      )})`;
    case "unary":
      return `(${expression.operator} ${formatExpression(expression.operand)})`;
    case "binary":
      return `(${formatExpression(expression.left)} ${
        expression.operator
      } ${formatExpression(expression.right)})`;
    case "conditional":
      return `(${[expression.test, expression.consequent, expression.alternate]
        .map((item) => formatExpression(item))
        .join(" ? ")})`;
    case "call":
      return `(${[expression.callee, ...expression.arguments]
        .map((item) => formatExpression(item))
        .join(" ")})`;
    case "index":
      return `${formatExpression(expression.object)}[${formatExpression(
        expression.index
      )}]`;
    default:
      return `(${formatExpression(expression.target)} ${
        expression.operator
      }= ${formatExpression(expression.value)})`;
  }
};

const formatOptional = (expression: Expression | null) =>
  expression === null ? "" : formatExpression(expression);

function formatStatement(statement: Statement): string {
  switch (statement.type) {
    case "let":
      return `let ${statement.name} = ${formatExpression(statement.value)};`;
    case "evaluate":
      return `${formatExpression(statement.expression)};`;
    case "block":
      return `{${statement.statements
        .map((s) => formatStatement(s))
        .join(" ")}}`;
    case "if":
      return `if ${formatExpression(statement.test)} <${formatStatement(
        statement.consequent
      )}>${
        statement.alternate === null
          ? ""
          : ` else <${formatStatement(statement.alternate)}>`
      }`;
    case "while":
      return `while ${formatExpression(statement.test)} <${formatStatement(
        statement.body
      )}>`;
    case "for":
      return `for (${
        statement.initial === null ? ";" : formatStatement(statement.initial)
      } ${formatOptional(statement.test)}; ${formatOptional(
        statement.update
      )}) <${formatStatement(statement.body)}>`;
    case "return":
      return `return ${formatOptional(statement.value)};`;
    default:
      return `${statement.type};`;
  }
}

/** Every parse of the program. An unambiguous program has exactly one. */
const parses = (input: string): string[] => {
  const outcome = parseProgram(input);
  return outcome.success
    ? outcome.values.map((statements) =>
        statements.map((s) => formatStatement(s)).join("\n")
      )
    : [outcome.error.message];
};

describe("minilang expressions", () => {
  it.each([
    [
      "a || b && c == d < e + f * g;",
      "(a || (b && (c == (d < (e + (f * g))))));"
    ],
    ["a - b - c;", "((a - b) - c);"],
    ["a % b / c * d;", "(((a % b) / c) * d);"],
    ["a ** b ** c;", "(a ** (b ** c));"],
    ["a ** -b * c;", "((a ** (- b)) * c);"],
    ["-!-a - -b;", "((- (! (- a))) - (- b));"],
    ["(a - b) * c;", "((a - b) * c);"],
    ["-a.b(c)[d];", '(- (a["b"] c)[d]);'],
    ["a.if(1)(2, 3).b;", '((a["if"] 1) 2 3)["b"];'],
    ["a = b.c = d[0] += e;", '(a = (b["c"] = (d[0] += e)));'],
    ["a ? b : c ? d : e;", "(a ? b ? (c ? d ? e));"],
    ["a ? b ? c : d : e;", "(a ? (b ? c ? d) ? e);"],
    ["a = b ? c = 1 : (d = 2);", "(a = (b ? (c = 1) ? (d = 2)));"],
    [
      "f([], [1, [2]], {}, {a: 1, 'b c': {if: 2}});",
      "(f [] [1 [2]] {} {a:1 b c:{if:2}});"
    ]
  ])("should parse %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(parses(input)).toStrictEqual([output]);
  });

  it.each([
    ["x => x;", "(x => {return x;});"],
    ["(x);", "x;"],
    ["(x) => x;", "(x => {return x;});"],
    ["((x)) - y;", "(x - y);"],
    ["() => (a, b) => a + b;", "( => {return (a b => {return (a + b);});});"],
    ["a ? (x) => y : z;", "(a ? (x => {return y;}) ? z);"],
    ["x => {};", "(x => {});"],
    ["x => ({});", "(x => {return {};});"],
    ["x => ({}).a;", '(x => {return {}["a"];});'],
    ["x => { a; };", "(x => {a;});"],
    ["x => function () {}(1);", "(x => {return (( => {}) 1);});"],
    ["(function (a) { return a; })(1);", "((a => {return a;}) 1);"]
  ])("should parse the function in %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(parses(input)).toStrictEqual([output]);
  });
});

describe("minilang statements", () => {
  it.each([
    // An `else` belongs to the nearest `if`.
    ["if (a) if (b) c; else d;", "if a <if b <c;> else <d;>>"],
    ["if (a) { if (b) c; } else d;", "if a <{if b <c;>}> else <d;>"],
    [
      "if (a) if (b) c; else d; else e;",
      "if a <if b <c;> else <d;>> else <e;>"
    ],
    [
      "if (a) while (b) for (;;) if (c) d; else e;",
      "if a <while b <for (; ; ) <if c <d;> else <e;>>>>"
    ],
    [
      "if (a) b; else if (c) d; else if (e) f;",
      "if a <b;> else <if c <d;> else <if e <f;>>>"
    ],
    [
      "if (a) while (b) c; else while (d) if (e) f;",
      "if a <while b <c;>> else <while d <if e <f;>>>"
    ],
    // A brace at the start of a statement is a block, never an object.
    ["{}", "{}"],
    ["{} (a);", "{}\na;"],
    ["{} [a];", "{}\n[a];"],
    ["{ {} -a; }", "{{} (- a);}"],
    // The same applies to functions.
    ["function f() {} (a);", "let f = ( => {});\na;"],
    ["function f(a, b) { return; }", "let f = (a b => {return ;});"],
    [
      "for (let i = 0; i < 9; i += 1) {}",
      "for (let i = 0; (i < 9); (i += 1)) <{}>"
    ],
    ["for (i = {}; ;) break;", "for ((i = {}); ; ) <break;>"],
    ["", ""]
  ])("should parse %s in only one way", (input, output) => {
    expect.assertions(1);
    expect(parses(input)).toStrictEqual([output]);
  });

  it("should record the position of every node", () => {
    expect.assertions(1);
    expect(parseProgram("\nlet x = a.b;")).toStrictEqual({
      success: true,
      values: [
        [
          {
            type: "let",
            name: "x",
            value: {
              type: "index",
              object: { type: "name", name: "a", start: 9, end: 10 },
              index: { type: "literal", value: "b", start: 11, end: 12 },
              start: 9,
              end: 12
            },
            start: 1,
            end: 13
          }
        ]
      ]
    });
  });

  it("should parse long and deeply nested programs", () => {
    expect.assertions(3);
    const depth = 500;
    const nested = `${"(".repeat(depth)}a${")".repeat(depth)};`;
    expect(parses(nested)).toStrictEqual(["a;"]);
    expect(parses(`${"{".repeat(depth)}${"}".repeat(depth)}`)).toHaveLength(1);
    expect(parses(`${"if (a) b; else ".repeat(depth)}c;`)).toHaveLength(1);
  });
});

describe("minilang errors", () => {
  it.each([
    ["let x = 1", '1:10: expected an operator or ";", received end of input'],
    ["let 1;", '1:5: expected a name, received "1"'],
    [
      "let a = 1;\nlet b = (a + ;",
      '2:14: expected an expression, received ";"'
    ],
    ["f(1,);", '1:5: expected an expression, received ")"'],
    ["1 = 2;", '1:3: expected an operator or ";", received "="'],
    ["-a ** b;", '1:4: expected an operator or ";", received "**"'],
    ["a + x => x;", '1:7: expected an operator or ";", received "=>"'],
    ["({a});", '1:4: expected ":", received "}"'],
    ["x => {a: 1};", '1:8: expected an operator or ";", received ":"'],
    [
      "if (a) let b = 1;",
      '1:8: expected a statement or an expression, received "let"'
    ],
    [
      "else a;",
      '1:1: expected a statement, an expression, or end of input, received "else"'
    ],
    ["function () {}", '1:10: expected a name, received "("'],
    [
      "{ a;",
      '1:5: expected a statement, an expression, or "}", received end of input'
    ]
  ])("should explain the syntax error in %s", (input, message) => {
    expect.assertions(1);
    expect(parses(input)).toStrictEqual([message]);
  });

  it.each([
    ["a;\n  a @ b;", '2:5: expected a token, received "@"'],
    ['"😀\\q"', '1:5: expected an escape character, received "q"'],
    ['"\\u12G4"', '1:6: expected a hexadecimal digit, received "G"'],
    ["'a\n'", '1:3: expected a character, "\\\\", or "\'", received "\\n"'],
    ["'a", '1:3: expected a character, "\\\\", or "\'", received end of input'],
    [
      "a; /* b * c",
      '1:4: expected a statement, an expression, or end of input, received "/* b * c"'
    ]
  ])("should explain the bad token in %s", (input, message) => {
    expect.assertions(1);
    expect(parses(input)).toStrictEqual([message]);
  });

  it("should report the location separately", () => {
    expect.assertions(1);
    expect(run("a;\n b c;")).toStrictEqual({
      success: false,
      output: [],
      error: {
        line: 2,
        column: 4,
        expected: ["an operator", '";"'],
        received: "c",
        message: '2:4: expected an operator or ";", received "c"'
      }
    });
  });
});

describe("minilang programs", () => {
  it.each([
    [
      "recursion",
      `
      // Both branches return.
      function fibonacci(n) {
        if (n < 2) return n; else return fibonacci(n - 1) + fibonacci(n - 2);
      }
      print(fibonacci(15));

      let isEven = n => n == 0 ? true : isOdd(n - 1);
      let isOdd = n => n == 0 ? false : isEven(n - 1);
      print(isEven(10), isOdd(10));
      `,
      ["610", "true false"]
    ],
    [
      "closures",
      `
      function counter() {
        let count = 0;
        return { next: () => count += 1, reset: () => { count = 0; } };
      }
      let a = counter();
      let b = counter();
      a.next(); a.next(); b.next();
      print(a.next(), b.next(), a.reset(), a.next());

      let functions = [];
      for (let i = 0; i < 3; i += 1) functions[i] = () => i;
      print(functions[0](), functions[1](), functions[2]());

      let compose = (f, g) => x => f(g(x));
      print(compose(x => x + 1, x => x * 2)(5));

      let totals = { a: 1 };
      totals.a += 2;
      totals['b'] = totals.a *= 5;
      print(totals);
      let second = (a, b) => { if (!b) return; return b; };
      print(second(1), second(1, 2));
      `,
      ["3 2 null 1", "0 1 2", "11", "{a: 15, b: 15}", "null 2"]
    ],
    [
      "a quicksort",
      `
      /* Sorts an array.
       * The first item is the pivot. */
      function sort(array, less) {
        if (array.length < 2) return array;
        let small = [];
        let large = [];
        for (let i = 1; i < array.length; i += 1)
          if (less(array[i], array[0])) small[small.length] = array[i];
          else large[large.length] = array[i];
        let result = sort(small, less);
        result[result.length] = array[0];
        let rest = sort(large, less);
        for (let i = 0; i < rest.length; i += 1) result[result.length] = rest[i];
        return result;
      }
      print(sort([3, 1, 4, 1, 5, 9, 2, 6], (a, b) => a < b));
      print(sort([3, 1, 2], (a, b) => a > b));
      `,
      ["[1, 1, 2, 3, 4, 5, 6, 9]", "[3, 2, 1]"]
    ],
    [
      "loops",
      `
      let primes = [];
      let n = 1;
      while (true) {
        n += 1;
        if (n > 30) break;
        let prime = true;
        for (let i = 0; i < primes.length; i += 1) {
          if (primes[i] ** 2 > n) break;
          if (n % primes[i] != 0) continue;
          prime = false;
        }
        if (prime) primes[primes.length] = n;
      }
      print(primes);

      let find = (array, value) => {
        for (let i = 0; ;) { if (array[i] == value) return i; i = i + 1; }
      };
      let log = n => { while (n > 0) { n = floor(n / 2); if (n == 1) return n; } };
      while (n > 40) {}
      for (;;) break;
      print(find(primes, 7), log(9), log(0));
      `,
      ["[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]", "3 1 null"]
    ],
    [
      "objects and strings",
      `
      let text = "to be or not to be";
      let counts = {};
      let word = '';
      for (let i = 0; i <= text.length; i += 1) {
        let char = i < text.length ? text[i] : " ";
        if (char == " ") {
          counts[word] = (counts[word] || 0) + 1;
          word = "";
        } else word += char;
      }
      print(counts, keys(counts), keys(null));
      print("tab\\t\\u0041\\"" + 1.5e1 + null + true, counts.missing, print);
      print(!null && 0, false && f(), null || "x", -2 - 1, 7 / 2, 2 >= 2);
      `,
      [
        "{to: 2, be: 2, or: 1, not: 1} [to, be, or, not] []",
        'tab\tA"15nulltrue null function',
        "0 false x -3 3.5 true"
      ]
    ]
  ])("should run a program with %s", (_name, input, output) => {
    expect.assertions(2);
    expect(parses(input)).toHaveLength(1);
    expect(run(input)).toStrictEqual({ success: true, output });
  });

  it.each([
    ["let a = 1;\nprint(a, b);", "2:10: b is not defined"],
    ["let f = 1; f();", "1:12: cannot call number"],
    ["true * [];", "1:1: cannot apply * to boolean and array"],
    ["1 + {};", "1:1: cannot apply + to number and object"],
    ["1 + print;", "1:1: cannot apply + to number and function"],
    ["let a = null; a.b;", "1:15: cannot index null"],
    ["let a = 1; a.b = 2;", "1:12: cannot index number"],
    ["[1, 2][2];", "1:1: no index 2"],
    ["[1][0 - 1];", "1:1: no index -1"],
    ["[1][0.5];", "1:1: no index 0.5"],
    ["[1].size;", "1:1: no index size"]
  ])("should locate the runtime error in %s", (input, message) => {
    expect.assertions(1);
    expect(run(input)).toMatchObject({ success: false, error: { message } });
  });

  it("should not hide other errors", () => {
    expect.assertions(1);
    const loop = "let f = () => f(); f();";
    expect(() => run(loop)).toThrow(RangeError);
  });
});
