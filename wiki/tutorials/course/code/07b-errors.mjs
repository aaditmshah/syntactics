// Chapter 7b. The state now remembers why this position went wrong, and its
// lists are linked: { head, tail } or null. Otherwise this is chapter 7.
//   Parser       = (continuation, state) -> state
//   Continuation = (value, state) -> state
//   State        = { result, continuations }
export const pure = (value) => (continuation, state) =>
  continuation(value, state);

const compose = (arrow, continuation) => (value, state) =>
  arrow(value)(continuation, state);

export const bind = (parser, arrow) => (continuation, state) =>
  parser(compose(arrow, continuation), state);

// The last parser runs first. Hence, what the first parser adds to the front of
// a list ends up at the front.
export const alt =
  (...parsers) =>
  (continuation, state) =>
    parsers.reduceRight((later, parser) => parser(continuation, later), state);

export const fail =
  (error) =>
  (_continuation, { result, continuations }) => ({
    result: result.success
      ? result
      : { success: false, errors: { head: error, tail: result.errors } },
    continuations
  });

export const read =
  (arrow) =>
  (continuation, { result, continuations }) => ({
    result,
    continuations: {
      head: compose(arrow, continuation),
      tail: continuations
    }
  });

// New items are added to the front. Hence, the last one is the oldest.
const oldestFirst = (list) => {
  const items = [];
  for (let rest = list; rest !== null; rest = rest.tail) items.push(rest.head);
  return items.reverse();
};

// Gives one value to every continuation in the list.
const concat = (continuations) => (value, state) =>
  oldestFirst(continuations).reduce(
    (later, continuation) => continuation(value, later),
    state
  );

export const fix = (combinators) => {
  const scope = (inherited) => {
    const states = { ...inherited };
    const parsers = {};
    for (const key of Object.keys(combinators))
      parsers[key] = (continuation, state) => {
        if (states[key] === null)
          return scope({ ...states, [key]: { continuations: null } })[key](
            continuation,
            state
          );
        const own = states[key];
        const { continuations } = own;
        own.continuations = { head: continuation, tail: continuations };
        if (continuations !== null) return state;
        const rec = { done: false, value: null };
        const explored = combinators[key](parsers)((value, later) => {
          if (rec.done) return rec.value(value, later);
          rec.value = { head: value, tail: rec.value };
          return later;
        }, state);
        const early = rec.value;
        rec.done = true;
        rec.value = concat(own.continuations);
        own.continuations = null;
        return oldestFirst(early).reduce(
          (later, value) => rec.value(value, later),
          explored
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

// The outermost continuation: a value which reaches it is a result.
const cons = (value, { result, continuations }) => ({
  result: {
    success: true,
    values: { head: value, tail: result.success ? result.values : null }
  },
  continuations
});

const empty = { result: { success: false, errors: null }, continuations: null };

export const begin = (parser) => parser(cons, empty);

export const next = (continuations, value) =>
  concat(continuations)(value, empty);
