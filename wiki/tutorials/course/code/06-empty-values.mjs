// Chapter 6. A nonterminal can produce a value without reading, i.e. before
// everyone who is waiting has arrived. Keep such values until the list is final.
export * from "./04-continuations.mjs";

export const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators)) {
    let waiting = null;
    parsers[key] = (continuation, state) => {
      if (waiting !== null) {
        waiting.push(continuation);
        return state;
      }
      const consumers = [continuation];
      const early = [];
      let done = false;
      const deliver = (value, later) =>
        consumers.reduce((acc, consumer) => consumer(value, acc), later);
      waiting = consumers;
      const result = combinators[key](parsers)((value, later) => {
        if (done) return deliver(value, later);
        early.push(value);
        return later;
      }, state);
      // Tie the knot: the list is final. Hence, deliver the early values.
      done = true;
      waiting = null;
      return early.reduce((later, value) => deliver(value, later), result);
    };
  }
  return parsers;
};
