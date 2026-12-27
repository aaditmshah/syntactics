// Small tools for looking at the engines. None of them is part of an engine.

// Turns a linked list, { head, tail } or null, into an array.
export const array = (list) => {
  const items = [];
  for (let rest = list; rest !== null; rest = rest.tail) items.push(rest.head);
  return items;
};

// Chapters 7b to 10 export only the nine functions of the library. This adds
// the `char` and `parse` which the earlier chapters have.
export const complete = (engine) => ({
  ...engine,
  char: (expected) =>
    engine.read((received) =>
      received === expected ? engine.pure(received) : engine.fail(expected)
    ),
  parse: (parser, input) => {
    let state = engine.begin(parser);
    for (const token of input) {
      if (state.continuations === null) return [];
      state = engine.next(state.continuations, token);
    }
    return state.result.success ? array(state.result.values) : [];
  }
});

// The state of chapter 4 is { values, reads }. From chapter 7b on it's
// { result, continuations }. This describes both in the same way.
const describe = (state) => {
  if ("reads" in state)
    return { values: state.values, errors: [], waiting: state.reads };
  const { result, continuations } = state;
  return {
    values: result.success ? array(result.values) : [],
    errors: result.success ? [] : array(result.errors),
    waiting: array(continuations)
  };
};

// The token stepper. Feeds the tokens one by one and prints every state.
export const watch = ({ begin, next }, parser, input) => {
  const print = (label, state) => {
    const { values, errors, waiting } = describe(state);
    const parts = [`results ${JSON.stringify(values)}`];
    if (errors.length > 0) parts.push(`errors ${JSON.stringify(errors)}`);
    parts.push(`reads waiting ${waiting.length}`);
    console.log(`${label.padEnd(9)} ${parts.join(", ")}`);
  };
  let state = begin(parser);
  print("start", state);
  for (const token of input) {
    if (describe(state).waiting.length === 0) {
      console.log(`${`at ${token}`.padEnd(9)} nobody is waiting for a token`);
      return;
    }
    state = next(state.reads ?? state.continuations, token);
    print(`after ${token}`, state);
  }
};
