// Chapter 7. `waiting` in chapter 6 belongs to the grammar. If an arrow throws,
// it's never reset, and the grammar is broken for ever. Give every use of the
// grammar from outside its own scope. This is what `states` does in the library.
export * from "./04-continuations.mjs";

export const fix = (combinators) => {
  const scope = (inherited) => {
    const states = { ...inherited };
    const parsers = {};
    for (const key of Object.keys(combinators))
      parsers[key] = (continuation, state) => {
        // Never entered in this scope. Continue in a scope which can remember it.
        if (states[key] === null)
          return scope({ ...states, [key]: { waiting: null } })[key](
            continuation,
            state
          );
        const own = states[key];
        if (own.waiting !== null) {
          own.waiting.push(continuation);
          return state;
        }
        const consumers = [continuation];
        const early = [];
        let done = false;
        const deliver = (value, later) =>
          consumers.reduce((acc, consumer) => consumer(value, acc), later);
        own.waiting = consumers;
        const result = combinators[key](parsers)((value, later) => {
          if (done) return deliver(value, later);
          early.push(value);
          return later;
        }, state);
        done = true;
        own.waiting = null;
        return early.reduce((later, value) => deliver(value, later), result);
      };
    return parsers;
  };
  return scope(
    Object.fromEntries(Object.keys(combinators).map((key) => [key, null]))
  );
};
