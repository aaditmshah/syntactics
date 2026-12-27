// Chapter 5. When a nonterminal is entered again before it has read anything,
// don't run it again. Add its continuation to the list of those who are waiting.
// This version has a bug, which chapter 6 finds and fixes.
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
      waiting = consumers;
      const result = combinators[key](parsers)(
        (value, later) =>
          consumers.reduce((acc, consumer) => consumer(value, acc), later),
        state
      );
      waiting = null;
      return result;
    };
  }
  return parsers;
};
