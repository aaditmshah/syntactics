// Chapter 7, first step. A visitor from outside gets a whole new office, i.e. a
// new grammar of chapter 6. The rules only ever see the parsers of that office.
import * as six from "./06-empty-values.mjs";

export * from "./04-continuations.mjs";

export const fix = (combinators) => {
  const plan = {};
  for (const key of Object.keys(combinators))
    plan[key] = (continuation, state) =>
      six.fix(combinators)[key](continuation, state);
  return plan;
};
