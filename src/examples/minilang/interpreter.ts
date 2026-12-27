import type { Position } from "../../driver";
import { locate } from "../../driver";
import type { Diagnostic, Span } from "../source";
import type { Assignment, Expression, Statement } from "./ast";
import { parseProgram } from "./parser";

type Callable = (...values: Value[]) => Value;

type Value =
  | Callable
  | Map<string, Value>
  | Value[]
  | boolean
  | number
  | string
  | null;

type RunOutcome =
  | { success: false; output: string[]; error: Diagnostic | RuntimeDiagnostic }
  | { success: true; output: string[] };

interface RuntimeDiagnostic extends Position {
  message: string;
}

class RuntimeError extends Error {
  public readonly offset: number;

  public constructor(message: string, span: Span) {
    super(message);
    this.name = "RuntimeError";
    this.offset = span.start;
  }
}

/** Closures share the variable and not only its value. */
interface Variable {
  value: Value;
}

/** The variables of one block. The block around it is its parent. */
interface Scope {
  variables: Map<string, Variable>;
  parent: Scope | null;
}

const declare = ({ variables }: Scope, name: string, value: Value): void => {
  variables.set(name, { value });
};

const enter = (
  parent: Scope | null,
  variables: Scope["variables"] = new Map()
): Scope => {
  const scope: Scope = { variables: new Map(), parent };
  for (const [name, { value }] of variables) declare(scope, name, value);
  return scope;
};

/** How a statement ended. A statement which ended normally is `null`. */
type Completion =
  | { type: "break" | "continue" }
  | { type: "return"; value: Value }
  | null;

const typeName = (value: Value): string => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return value instanceof Map ? "object" : typeof value;
};

const show = (value: Value): string => {
  if (Array.isArray(value))
    return `[${value.map((item) => show(item)).join(", ")}]`;
  if (value instanceof Map) {
    const entries = [...value].map(([key, item]) => `${key}: ${show(item)}`);
    return `{${entries.join(", ")}}`;
  }
  return typeof value === "function" ? "function" : String(value);
};

const isTruthy = (value: Value): boolean => value !== null && value !== false;

type Arithmetic = (left: number, right: number) => boolean | number;

const arithmetic: Record<string, Arithmetic> = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => left / right,
  "%": (left, right) => left % right,
  "**": (left, right) => left ** right,
  "<": (left, right) => left < right,
  "<=": (left, right) => left <= right,
  ">": (left, right) => left > right,
  ">=": (left, right) => left >= right
};

const operate = (
  operator: string,
  left: Value,
  right: Value,
  span: Span
): Value => {
  if (operator === "==") return left === right;
  if (operator === "!=") return left !== right;
  if (
    operator === "+" &&
    (typeof left === "string" || typeof right === "string")
  )
    return show(left) + show(right);
  if (typeof left !== "number" || typeof right !== "number")
    throw new RuntimeError(
      `cannot apply ${operator} to ${typeName(left)} and ${typeName(right)}`,
      span
    );
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- the grammar has no other operators
  return arithmetic[operator]!(left, right);
};

/** Checks that the index exists and returns it. */
const checkIndex = (length: number, index: Value, span: Span): number => {
  if (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < length
  )
    return index;
  throw new RuntimeError(`no index ${show(index)}`, span);
};

const getProperty = (object: Value, index: Value, span: Span): Value => {
  if (object instanceof Map) return object.get(show(index)) ?? null;
  if (typeof object !== "string" && !Array.isArray(object))
    throw new RuntimeError(`cannot index ${typeName(object)}`, span);
  if (index === "length") return object.length;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- in bounds
  return object[checkIndex(object.length, index, span)]!;
};

const setProperty = (
  object: Value,
  index: Value,
  value: Value,
  span: Span
): void => {
  if (object instanceof Map) object.set(show(index), value);
  // An array can grow by one item at a time.
  else if (Array.isArray(object))
    object[checkIndex(object.length + 1, index, span)] = value;
  else throw new RuntimeError(`cannot index ${typeName(object)}`, span);
};

/** Finds the variable in the nearest block which declares it. */
const lookup = (
  { variables, parent }: Scope,
  name: string,
  span: Span
): Variable => {
  const variable = variables.get(name);
  if (variable !== undefined) return variable;
  if (parent === null) throw new RuntimeError(`${name} is not defined`, span);
  return lookup(parent, name, span);
};

const assign = (expression: Assignment, scope: Scope): Value => {
  const { target, operator, value } = expression;
  const compute = (current: () => Value): Value =>
    operator === ""
      ? evaluate(value, scope)
      : operate(operator, current(), evaluate(value, scope), expression);

  if (target.type === "name") {
    const variable = lookup(scope, target.name, target);
    variable.value = compute(() => variable.value);
    return variable.value;
  }
  const object = evaluate(target.object, scope);
  const index = evaluate(target.index, scope);
  const result = compute(() => getProperty(object, index, target));
  setProperty(object, index, result, target);
  return result;
};

function evaluate(expression: Expression, scope: Scope): Value {
  switch (expression.type) {
    case "literal":
      return expression.value;
    case "name":
      return lookup(scope, expression.name, expression).value;
    case "array":
      return expression.items.map((item) => evaluate(item, scope));
    case "object":
      return new Map(
        expression.properties.map(({ key, value }) => [
          key,
          evaluate(value, scope)
        ])
      );
    case "function": {
      const { parameters, body } = expression;
      return (...values) => {
        const local = enter(scope);
        for (const [index, name] of parameters.entries())
          declare(local, name, values[index] ?? null);
        const completion = execute(body, local);
        return completion?.type === "return" ? completion.value : null;
      };
    }
    case "unary": {
      const operand = evaluate(expression.operand, scope);
      if (expression.operator === "!") return !isTruthy(operand);
      return operate("-", 0, operand, expression);
    }
    case "binary": {
      const { operator } = expression;
      const left = evaluate(expression.left, scope);
      if (operator === "&&" && !isTruthy(left)) return left;
      if (operator === "||" && isTruthy(left)) return left;
      const right = evaluate(expression.right, scope);
      return operator === "&&" || operator === "||"
        ? right
        : operate(operator, left, right, expression);
    }
    case "conditional":
      return isTruthy(evaluate(expression.test, scope))
        ? evaluate(expression.consequent, scope)
        : evaluate(expression.alternate, scope);
    case "call": {
      const callee = evaluate(expression.callee, scope);
      if (typeof callee !== "function")
        throw new RuntimeError(`cannot call ${typeName(callee)}`, expression);
      return callee(
        ...expression.arguments.map((argument) => evaluate(argument, scope))
      );
    }
    case "index":
      return getProperty(
        evaluate(expression.object, scope),
        evaluate(expression.index, scope),
        expression
      );
    default:
      return assign(expression, scope);
  }
}

const executeAll = (statements: Statement[], scope: Scope): Completion => {
  for (const statement of statements) {
    const completion = execute(statement, scope);
    if (completion !== null) return completion;
  }
  return null;
};

function execute(statement: Statement, scope: Scope): Completion {
  switch (statement.type) {
    case "let":
      declare(scope, statement.name, evaluate(statement.value, scope));
      return null;
    case "evaluate":
      evaluate(statement.expression, scope);
      return null;
    case "block":
      return executeAll(statement.statements, enter(scope));
    case "if":
      if (isTruthy(evaluate(statement.test, scope)))
        return execute(statement.consequent, scope);
      return statement.alternate === null
        ? null
        : execute(statement.alternate, scope);
    case "while":
      while (isTruthy(evaluate(statement.test, scope))) {
        const completion = execute(statement.body, scope);
        if (completion?.type === "break") break;
        if (completion?.type === "return") return completion;
      }
      return null;
    case "for": {
      const { initial, test, update, body } = statement;
      let local = enter(scope);
      if (initial !== null) execute(initial, local);
      const goesOn = () => test === null || isTruthy(evaluate(test, local));
      while (goesOn()) {
        const completion = execute(body, local);
        if (completion?.type === "break") break;
        if (completion?.type === "return") return completion;
        // Every iteration has its own variables.
        local = enter(local.parent, local.variables);
        if (update !== null) evaluate(update, local);
      }
      return null;
    }
    case "return":
      return {
        type: "return",
        value:
          statement.value === null ? null : evaluate(statement.value, scope)
      };
    default:
      return { type: statement.type };
  }
}

/** Runs a program and returns whatever it printed. */
const run = (input: string): RunOutcome => {
  const output: string[] = [];
  const program = parseProgram(input);
  if (!program.success) return { success: false, output, error: program.error };

  const scope = enter(null);
  declare(scope, "print", (...values) => {
    output.push(values.map((value) => show(value)).join(" "));
    return null;
  });
  declare(scope, "floor", (value) => Math.floor(Number(value)));
  declare(scope, "keys", (value) =>
    value instanceof Map ? [...value.keys()] : []
  );

  try {
    executeAll(program.values[0], scope);
    return { success: true, output };
  } catch (error: unknown) {
    if (!(error instanceof RuntimeError)) throw error;
    const { line, column } = locate(input, error.offset);
    const message = `${line}:${column}: ${error.message}`;
    return { success: false, output, error: { line, column, message } };
  }
};

export { run };
