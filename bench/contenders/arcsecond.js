// Arcsecond 5's `regex` copies and decodes the whole remaining input every time,
// which makes it quadratic. Hence, this grammar reads one character at a time.
import A from "arcsecond";

const satisfy = (predicate) =>
  A.anyChar.chain((c) => (predicate(c) ? A.succeedWith(c) : A.fail("char")));
const oneOf = (chars) => satisfy((c) => chars.includes(c));
const join = (parser) => parser.map((parts) => parts.join(""));
const optional = (parser) => A.possibly(parser).map((x) => x ?? "");

const space = A.many(oneOf(" \n\r\t"));
const token = (parser) => A.sequenceOf([parser, space]).map(([x]) => x);
const word = (text) => token(A.str(text));
const mark = (text) => token(A.char(text));

const digits = join(A.many1(A.digit));
const number = token(
  join(
    A.sequenceOf([
      optional(A.char("-")),
      A.choice([A.char("0"), digits]),
      optional(join(A.sequenceOf([A.char("."), digits]))),
      optional(join(A.sequenceOf([oneOf("Ee"), optional(oneOf("+-")), digits])))
    ])
  )
).map(Number);

const hex = satisfy((c) => /[0-9A-Fa-f]/.test(c));
const escape = A.sequenceOf([
  A.char("\\"),
  A.choice([
    oneOf('"\\/bfnrt'),
    join(A.sequenceOf([A.char("u"), hex, hex, hex, hex]))
  ])
]).map(([, c]) => JSON.parse(`"\\${c}"`));
const plain = satisfy((c) => c >= " " && c !== '"' && c !== "\\");
const string = token(
  A.sequenceOf([
    A.char('"'),
    join(A.many(A.choice([plain, escape]))),
    A.char('"')
  ]).map(([, s]) => s)
);

const value = A.recursiveParser(() =>
  A.choice([
    object,
    array,
    string,
    number,
    word("true").map(() => true),
    word("false").map(() => false),
    word("null").map(() => null)
  ])
);
const commas = A.sepBy(mark(","));
const array = A.between(mark("["))(mark("]"))(commas(value));
const pair = A.sequenceOf([string, mark(":"), value]).map(([k, , v]) => [k, v]);
const object = A.between(mark("{"))(mark("}"))(commas(pair)).map(
  Object.fromEntries
);
const document = A.sequenceOf([space, value, A.endOfInput]).map(([, x]) => x);

const chain = (operand, operator) =>
  A.sequenceOf([operand, A.many(A.sequenceOf([operator, operand]))]).map(
    ([first, rest]) => rest.reduce((a, [f, b]) => f(a, b), first)
  );
const operator = (char, f) => A.char(char).map(() => f);
const expression = A.recursiveParser(() =>
  chain(
    term,
    A.choice([operator("+", (a, b) => a + b), operator("-", (a, b) => a - b)])
  )
);
const factor = A.choice([
  digits.map(Number),
  A.between(A.char("("))(A.char(")"))(expression)
]);
const term = chain(
  factor,
  A.choice([operator("*", (a, b) => a * b), operator("/", (a, b) => a / b)])
);
const whole = A.sequenceOf([expression, A.endOfInput]).map(([x]) => x);

const run = (parser) => (input) => {
  const outcome = parser.run(input);
  if (outcome.isError) throw new Error(outcome.error);
  return outcome.result;
};

export default { json: run(document), arithmetic: run(whole) };
