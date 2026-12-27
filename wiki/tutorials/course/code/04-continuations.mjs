// Chapter 4. Tell the parser in advance what to do with its value.
//   Parser       = (continuation, state) -> state
//   Continuation = (value, state) -> state
//   State        = { values, reads }, shared by every thread at this position
export const empty = { values: [], reads: [] };

export const pure = (value) => (continuation, state) =>
  continuation(value, state);

export const fail = () => (_continuation, state) => state;

export const read = (accept) => (continuation, state) => ({
  ...state,
  reads: [...state.reads, (token, later) => accept(token)(continuation, later)]
});

// `bind` runs once. It isn't rebuilt for every token as in chapter 3.
export const bind = (parser, arrow) => (continuation, state) =>
  parser((value, later) => arrow(value)(continuation, later), state);

export const alt =
  (...parsers) =>
  (continuation, state) =>
    parsers.reduce((later, parser) => parser(continuation, later), state);

export const map = (morphism, ...parsers) => {
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(morphism(...values))
      : bind(parsers[index], (value) => iterate(index + 1, [...values, value]));
  return iterate(0, []);
};

export const char = (expected) =>
  read((received) => (received === expected ? pure(received) : fail()));

export const begin = (parser) =>
  parser(
    (value, state) => ({ ...state, values: [...state.values, value] }),
    empty
  );

export const next = (reads, token) =>
  reads.reduce((state, resume) => resume(token, state), empty);

export const parse = (parser, input) => {
  let state = begin(parser);
  for (const token of input) state = next(state.reads, token);
  return state.values;
};
