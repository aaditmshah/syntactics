import P from "parsimmon";

import { numberRegex, stringRegex } from "./lexers.js";

const space = P.regexp(/[ \n\r\t]*/);
const token = (parser) => parser.skip(space);
const word = (text) => token(P.string(text));

const { value } = P.createLanguage({
  value: (r) =>
    P.alt(r.object, r.array, r.string, r.number, r.true, r.false, r.null),
  true: () => word("true").result(true),
  false: () => word("false").result(false),
  null: () => word("null").result(null),
  string: () => token(P.regexp(stringRegex)).map((s) => JSON.parse(s)),
  number: () => token(P.regexp(numberRegex)).map(Number),
  array: (r) =>
    word("[")
      .then(r.value.sepBy(word(",")))
      .skip(word("]")),
  pair: (r) => P.seq(r.string.skip(word(":")), r.value),
  object: (r) =>
    word("{")
      .then(r.pair.sepBy(word(",")))
      .skip(word("}"))
      .map(Object.fromEntries)
});
const document = space.then(value);

const chain = (operand, operator) =>
  P.seqMap(operand, P.seq(operator, operand).many(), (first, rest) =>
    rest.reduce((a, [f, b]) => f(a, b), first)
  );

const { expression } = P.createLanguage({
  expression: (r) =>
    chain(
      r.term,
      P.alt(
        P.string("+").result((a, b) => a + b),
        P.string("-").result((a, b) => a - b)
      )
    ),
  term: (r) =>
    chain(
      r.factor,
      P.alt(
        P.string("*").result((a, b) => a * b),
        P.string("/").result((a, b) => a / b)
      )
    ),
  factor: (r) =>
    P.alt(
      P.regexp(/[0-9]+/).map(Number),
      r.expression.wrap(P.string("("), P.string(")"))
    )
});

export default {
  json: (input) => document.tryParse(input),
  arithmetic: (input) => expression.tryParse(input)
};
