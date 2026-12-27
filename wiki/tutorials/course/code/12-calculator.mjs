// Chapter 12. A calculator and the driver which it needs, on top of the library.
import {
  alt,
  begin,
  expectations,
  fail,
  fix,
  map,
  next,
  pure,
  read
} from "./10-shared-entries.mjs";
import { array } from "./helpers.mjs";

// The second argument of `read` says what it is waiting for.
const satisfy = (predicate, label, convert = (token) => token) =>
  read(
    (received) => (predicate(received) ? pure(convert(received)) : fail(label)),
    label
  );

export const char = (expected) =>
  satisfy((received) => received === expected, `"${expected}"`);

export const digit = satisfy(
  (received) => "0123456789".includes(received),
  "a digit",
  Number
);

export const { sum } = fix({
  sum: ({ sum, product }) =>
    alt(
      product,
      map((x, _, y) => x + y, sum, char("+"), product),
      map((x, _, y) => x - y, sum, char("-"), product)
    ),
  product: ({ product, factor }) =>
    alt(
      factor,
      map((x, _, y) => x * y, product, char("*"), factor),
      map((x, _, y) => x / y, product, char("/"), factor)
    ),
  factor: ({ sum, factor, number }) =>
    alt(
      number,
      map((_open, x, _close) => x, char("("), sum, char(")")),
      map((_, x) => -x, char("-"), factor)
    ),
  number: ({ number }) =>
    alt(
      digit,
      map((x, y) => 10 * x + y, number, digit)
    )
});

// The four ways in which a parse can end.
export const parse = (parser, input) => {
  let state = begin(parser);
  let index = 0;
  const outcome = () => {
    const { result, continuations } = state;
    if (result.success) return { values: array(result.values) };
    if (continuations !== null)
      return {
        problem: "incomplete",
        index,
        expected: expectations(continuations)
      };
    const expected = [...new Set(array(result.errors))];
    return { problem: "rejected", index: Math.max(index - 1, 0), expected };
  };
  for (const token of input) {
    const { result, continuations } = state;
    if (continuations === null)
      return result.success
        ? { problem: "trailing", index, expected: ["the end of the input"] }
        : outcome();
    state = next(continuations, token);
    index += 1;
  }
  return outcome();
};

export const report = (parser, input) => {
  const { values, index, expected } = parse(parser, input);
  return values === undefined
    ? `${input}\n${" ".repeat(index)}^ expected ${expected.join(" or ")}`
    : `${input} = ${values.join(" or ")}`;
};
