import type { Span } from "../source";

interface Literal extends Span {
  type: "literal";
  value: boolean | number | string | null;
}

/** A column, whose name can be qualified, e.g. `schema.table.column`. */
interface Column extends Span {
  type: "column";
  path: string[];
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

interface IsNull extends Span {
  type: "isNull";
  operand: Expression;
  negated: boolean;
}

interface Between extends Span {
  type: "between";
  operand: Expression;
  low: Expression;
  high: Expression;
  negated: boolean;
}

interface Like extends Span {
  type: "like";
  operand: Expression;
  pattern: Expression;
  escape: Expression | null;
  negated: boolean;
}

interface In extends Span {
  type: "in";
  operand: Expression;
  options: Expression[] | Query;
  negated: boolean;
}

interface Exists extends Span {
  type: "exists";
  query: Query;
}

/** A query which is used as a value. */
interface Subquery extends Span {
  type: "subquery";
  query: Query;
}

interface Branch {
  test: Expression;
  result: Expression;
}

interface Case extends Span {
  type: "case";
  /** The value which every branch is compared with. */
  subject: Expression | null;
  branches: Branch[];
  otherwise: Expression | null;
}

interface Call extends Span {
  type: "call";
  name: string;
  distinct: boolean;
  /** The star is only for functions like `count(*)`. */
  arguments: Expression[] | "*";
}

interface Cast extends Span {
  type: "cast";
  operand: Expression;
  to: DataType;
}

type Expression =
  | Between
  | Binary
  | Call
  | Case
  | Cast
  | Column
  | Exists
  | In
  | IsNull
  | Like
  | Literal
  | Subquery
  | Unary;

/** A type and its parameters, e.g. `DECIMAL(10, 2)`. */
interface DataType extends Span {
  name: string;
  parameters: number[];
}

/** `*` or `table.*`. */
interface Star extends Span {
  type: "star";
  path: string[];
}

interface Projection extends Span {
  type: "projection";
  expression: Expression;
  alias: string | null;
}

interface Table extends Span {
  type: "table";
  path: string[];
  alias: string | null;
}

interface DerivedTable extends Span {
  type: "derived";
  query: Query;
  alias: string;
}

type JoinKind = "cross" | "full" | "inner" | "left" | "right";

/** `null` is only for cross joins and natural joins. */
type JoinCondition = Expression | string[] | "natural" | null;

interface Join extends Span {
  type: "join";
  kind: JoinKind;
  left: TableReference;
  right: TableReference;
  condition: JoinCondition;
}

type TableReference = DerivedTable | Join | Table;

interface Select extends Span {
  type: "select";
  distinct: boolean;
  projections: (Projection | Star)[];
  from: TableReference[];
  where: Expression | null;
  groupBy: Expression[];
  having: Expression | null;
}

interface SetOperation extends Span {
  type: "set";
  operator: "except" | "intersect" | "union";
  all: boolean;
  left: QueryBody;
  right: QueryBody;
}

/** A query between parentheses is an operand of its own. */
type QueryBody = Query | Select | SetOperation;

interface Order extends Span {
  expression: Expression;
  descending: boolean;
  nulls: "first" | "last" | null;
}

interface CommonTable extends Span {
  name: string;
  columns: string[];
  query: Query;
}

interface With {
  recursive: boolean;
  tables: CommonTable[];
}

interface Query extends Span {
  type: "query";
  with: With | null;
  body: QueryBody;
  orderBy: Order[];
  limit: Expression | null;
  offset: Expression | null;
}

interface Insert extends Span {
  type: "insert";
  table: string[];
  columns: string[];
  /** The rows, or the query which makes them. */
  source: Expression[][] | Query;
}

interface Update extends Span {
  type: "update";
  table: Table;
  assignments: { column: string; value: Expression }[];
  where: Expression | null;
}

interface Delete extends Span {
  type: "delete";
  table: Table;
  where: Expression | null;
}

interface Reference {
  table: string[];
  columns: string[];
}

type ColumnConstraint =
  | { type: "check" | "default"; expression: Expression }
  | { type: "notNull" | "null" | "primaryKey" | "unique" }
  | { type: "references"; reference: Reference };

interface ColumnDefinition extends Span {
  type: "column";
  name: string;
  dataType: DataType;
  constraints: ColumnConstraint[];
}

type TableConstraint =
  | { type: "check"; expression: Expression }
  | { type: "foreignKey"; columns: string[]; reference: Reference }
  | { type: "primaryKey" | "unique"; columns: string[] };

interface CreateTable extends Span {
  type: "createTable";
  ifNotExists: boolean;
  table: string[];
  definitions: (ColumnDefinition | TableConstraint)[];
}

type Statement = CreateTable | Delete | Insert | Query | Update;

export type {
  Expression,
  Case,
  Branch,
  DataType,
  Star,
  Projection,
  Table,
  JoinKind,
  JoinCondition,
  Join,
  TableReference,
  Select,
  SetOperation,
  QueryBody,
  Order,
  CommonTable,
  With,
  Query,
  Update,
  Reference,
  ColumnConstraint,
  ColumnDefinition,
  TableConstraint,
  CreateTable,
  Statement
};
