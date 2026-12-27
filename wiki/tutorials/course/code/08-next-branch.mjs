// Chapter 8. Make every call a tail call. A parser no longer returns a state to
// its caller. It passes the state to `morphism`, which says what to do next.
//   Parser       = (continuation, state, morphism) -> answer
//   Continuation = (value, state, morphism) -> answer
//   Morphism     = state -> answer
// Lists are now linked, as in the library: { head, tail } or null.
export const pure = (value) => (continuation, state, morphism) =>
  continuation(value, state, morphism);

const compose = (arrow, continuation) => (value, state, morphism) =>
  arrow(value)(continuation, state, morphism);

export const bind = (parser, arrow) => (continuation, state, morphism) =>
  parser(compose(arrow, continuation), state, morphism);

export const alt =
  (...parsers) =>
  (continuation, state, morphism) => {
    let rest = morphism;
    for (const parser of parsers) {
      const after = rest;
      rest = (later) => parser(continuation, later, after);
    }
    return rest(state);
  };

export const fail =
  (error) =>
  (_continuation, { result, continuations }, morphism) =>
    morphism({
      result: result.success
        ? result
        : { success: false, errors: { head: error, tail: result.errors } },
      continuations
    });

export const read =
  (arrow) =>
  (continuation, { result, continuations }, morphism) =>
    morphism({
      result,
      continuations: {
        head: compose(arrow, continuation),
        tail: continuations
      }
    });

// Gives one value to every continuation in the list.
const concat = (continuations) => (value, state, morphism) => {
  let rest = morphism;
  for (let list = continuations; list !== null; list = list.tail) {
    const after = rest;
    const { head } = list;
    rest = (later) => head(value, later, after);
  }
  return rest(state);
};

export const fix = (combinators) => {
  const scope = (inherited) => {
    const states = { ...inherited };
    const parsers = {};
    for (const key of Object.keys(combinators))
      parsers[key] = (continuation, state, morphism) => {
        if (states[key] === null)
          return scope({ ...states, [key]: { continuations: null } })[key](
            continuation,
            state,
            morphism
          );
        const own = states[key];
        const { continuations } = own;
        own.continuations = { head: continuation, tail: continuations };
        if (continuations !== null) return morphism(state);
        const rec = { done: false, value: null };
        const tie = (later) => {
          const early = rec.value;
          rec.done = true;
          rec.value = concat(own.continuations);
          own.continuations = null;
          let rest = morphism;
          for (let list = early; list !== null; list = list.tail) {
            const after = rest;
            const { head } = list;
            rest = (last) => rec.value(head, last, after);
          }
          return rest(later);
        };
        return combinators[key](parsers)(
          (value, later, after) => {
            if (rec.done) return rec.value(value, later, after);
            rec.value = { head: value, tail: rec.value };
            return after(later);
          },
          state,
          tie
        );
      };
    return parsers;
  };
  return scope(
    Object.fromEntries(Object.keys(combinators).map((key) => [key, null]))
  );
};

export const map = (morphism, ...parsers) => {
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(morphism(...values))
      : bind(parsers[index], (value) => iterate(index + 1, [...values, value]));
  return iterate(0, []);
};

const cons = (value, { result, continuations }, morphism) =>
  morphism({
    result: {
      success: true,
      values: { head: value, tail: result.success ? result.values : null }
    },
    continuations
  });

const empty = { result: { success: false, errors: null }, continuations: null };

const identity = (state) => state;

export const begin = (parser) => parser(cons, empty, identity);

export const next = (continuations, value) =>
  concat(continuations)(value, empty, identity);
