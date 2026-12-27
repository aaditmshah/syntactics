// Chapter 1. A parser is a function from an input to every way of reading a
// beginning of it. Each way is a pair: the value, and the rest of the input.
export const pure = (value) => (input) => [[value, input]];

export const fail = () => (_input) => [];

export const read = (accept) => (input) =>
  input === "" ? [] : accept(input[0])(input.slice(1));

export const bind = (parser, arrow) => (input) =>
  parser(input).flatMap(([value, rest]) => arrow(value)(rest));

export const alt =
  (...parsers) =>
  (input) =>
    parsers.flatMap((parser) => parser(input));

// Everything below is defined with the five functions above.
export const map = (morphism, ...parsers) => {
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(morphism(...values))
      : bind(parsers[index], (value) => iterate(index + 1, [...values, value]));
  return iterate(0, []);
};

export const char = (expected) =>
  read((received) => (received === expected ? pure(received) : fail()));

// Only the ways which read the whole input are answers.
export const parse = (parser, input) =>
  parser(input)
    .filter(([_value, rest]) => rest === "")
    .map(([value]) => value);
