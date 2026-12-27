import type { Span } from "../source";

interface Literal extends Span {
  type: "literal";
  value: boolean | number | string | null;
}

interface Name extends Span {
  type: "name";
  name: string;
}

interface ArrayLiteral extends Span {
  type: "array";
  items: Expression[];
}

interface Property {
  key: string;
  value: Expression;
}

interface ObjectLiteral extends Span {
  type: "object";
  properties: Property[];
}

interface FunctionLiteral extends Span {
  type: "function";
  parameters: string[];
  body: Statement;
}

interface Unary extends Span {
  type: "unary";
  operator: string;
  operand: Expression;
}

interface Binary extends Span {
  type: "binary";
  operator: string;
  left: Expression;
  right: Expression;
}

interface Conditional extends Span {
  type: "conditional";
  test: Expression;
  consequent: Expression;
  alternate: Expression;
}

interface Call extends Span {
  type: "call";
  callee: Expression;
  arguments: Expression[];
}

/** Both `object.key` and `object["key"]`. */
interface Index extends Span {
  type: "index";
  object: Expression;
  index: Expression;
}

type Target = Index | Name;

interface Assignment extends Span {
  type: "assignment";
  target: Target;
  /** The operator of a compound assignment, e.g. `+` for `+=`, or nothing. */
  operator: string;
  value: Expression;
}

type Expression =
  | ArrayLiteral
  | Assignment
  | Binary
  | Call
  | Conditional
  | FunctionLiteral
  | Index
  | Literal
  | Name
  | ObjectLiteral
  | Unary;

/** Both `let name = value;` and `function name() {}`. */
interface Let extends Span {
  type: "let";
  name: string;
  value: Expression;
}

interface Evaluate extends Span {
  type: "evaluate";
  expression: Expression;
}

interface Block extends Span {
  type: "block";
  statements: Statement[];
}

interface If extends Span {
  type: "if";
  test: Expression;
  consequent: Statement;
  alternate: Statement | null;
}

interface While extends Span {
  type: "while";
  test: Expression;
  body: Statement;
}

interface For extends Span {
  type: "for";
  initial: Evaluate | Let | null;
  test: Expression | null;
  update: Expression | null;
  body: Statement;
}

interface Return extends Span {
  type: "return";
  value: Expression | null;
}

interface Jump extends Span {
  type: "break" | "continue";
}

type Statement = Block | Evaluate | For | If | Jump | Let | Return | While;

export type {
  Name,
  Property,
  Target,
  Assignment,
  Expression,
  Let,
  Evaluate,
  Block,
  Jump,
  Statement
};
