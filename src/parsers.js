const pure = (value) => ({ case: "pure", value });

const bind = (parser, arrow) => ({ case: "bind", parser, arrow });

const map = (morphism, ...parsers) => {
  const iterate = (tail, index) => {
    let { length } = parsers;
    if (index < length)
      return bind(parsers[index], (head) => iterate({ head, tail }, index + 1));
    // eslint-disable-next-line unicorn/no-new-array -- performance optimization
    const results = new Array(length);
    for (let list = tail; list !== null; list = list.tail)
      results[(length -= 1)] = list.head;
    return pure(morphism(...results));
  };

  return iterate(null, 0);
};

const alt = (...parsers) => ({ case: "alt", parsers });

const pack = (parser) => ({ case: "pack", parser });

const fail = (error) => ({ case: "fail", error });

const read = (arrow, label = null) => ({ case: "read", arrow, label });

// Every nonterminal is one stable object, because `apply` uses its identity to
// recognize when two threads enter the same nonterminal at the same position.
const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = { case: "fix", key, combinators, parsers };
  return parsers;
};

// The interpreter is a parser written in continuation-passing style and then
// defunctionalized: `closure` is the function being called, and `inputs` are its
// arguments. See wiki/research/engine-notes.md for the version with functions.
// - `continuation` says what to do with a value.
// - `morphism` says what to do after this branch, i.e. the next alternative.
// - `state` accumulates the results and the suspended reads of this position.
const apply = (application) => {
  let { closure, inputs } = application;

  // The nonterminals entered during this step, i.e. at this input position. This
  // is the closure of an LR item set. It's local to the step. Hence, parse states
  // are persistent, and an exception thrown by an arrow can't corrupt them.
  const entries = new Map();

  while (closure.case !== "identity") {
    switch (closure.case) {
      case "pure": {
        const { value } = closure;
        const { continuation, state, morphism } = inputs;
        closure = continuation;
        inputs = { value, state, morphism };
        continue;
      }
      case "bind": {
        const { parser, arrow } = closure;
        const { continuation, state, morphism } = inputs;
        closure = parser;
        inputs = {
          continuation: { case: "compose", arrow, continuation, label: null },
          state,
          morphism
        };
        continue;
      }
      case "compose": {
        const { arrow, continuation } = closure;
        const { value, state, morphism } = inputs;
        closure = arrow(value);
        inputs = { continuation, state, morphism };
        continue;
      }
      case "alt": {
        const { parsers } = closure;
        const { continuation, state, morphism } = inputs;
        closure = morphism;
        for (const parser of parsers)
          closure = { case: "run", parser, continuation, morphism: closure };
        inputs = { state };
        continue;
      }
      case "run": {
        const { parser, continuation, morphism } = closure;
        const { state } = inputs;
        closure = parser;
        inputs = { continuation, state, morphism };
        continue;
      }
      case "fail": {
        const { error } = closure;
        const {
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result: result.success
              ? result
              : {
                  success: false,
                  errors: { head: error, tail: result.errors }
                },
            continuations
          }
        };
        continue;
      }
      case "read": {
        const { arrow, label } = closure;
        const {
          continuation,
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result,
            continuations: {
              head: { case: "compose", arrow, continuation, label },
              tail: continuations
            }
          }
        };
        continue;
      }
      case "fix": {
        const { continuation, state, morphism } = inputs;
        const entry = entries.get(closure);
        if (entry === undefined) {
          const { key, combinators, parsers } = closure;
          const reduce = {
            case: "reduce",
            continuations: { head: continuation, tail: null },
            entries,
            values: null
          };
          entries.set(closure, reduce);
          closure = combinators[key](parsers);
          inputs = { continuation: reduce, state, morphism };
          continue;
        }
        // Somebody already entered this nonterminal at this position. Wait for its
        // values instead of parsing it again. This is what permits left recursion.
        entry.continuations = { head: continuation, tail: entry.continuations };
        closure = morphism;
        for (let list = entry.values; list !== null; list = list.tail)
          closure = {
            case: "resume",
            continuation,
            value: list.head,
            morphism: closure
          };
        inputs = { state };
        continue;
      }
      case "reduce": {
        // Values produced without consuming a token are remembered for the
        // continuations which are yet to be registered during the same step.
        if (closure.entries === entries)
          closure.values = { head: inputs.value, tail: closure.values };
        closure = { case: "concat", continuations: closure.continuations };
        continue;
      }
      case "pack": {
        const { parser } = closure;
        const { continuation, state, morphism } = inputs;
        closure = parser;
        inputs = {
          continuation: {
            case: "collect",
            continuation,
            entries: null,
            forest: null
          },
          state,
          morphism
        };
        continue;
      }
      case "collect": {
        const collector = closure;
        const { value, state, morphism } = inputs;
        // All the values of one step are different ways of parsing the same span.
        // Only the first one continues. The others join its forest, which may
        // even contain itself. This is a shared packed parse forest.
        if (collector.entries === entries) {
          collector.forest.alternatives.push(value);
          closure = morphism;
          inputs = { state };
          continue;
        }
        const forest = { alternatives: [value] };
        collector.entries = entries;
        collector.forest = forest;
        closure = collector.continuation;
        inputs = { value: forest, state, morphism };
        continue;
      }
      case "concat": {
        let { continuations } = closure;
        const { value, state, morphism } = inputs;
        closure = morphism;
        while (continuations !== null) {
          closure = {
            case: "resume",
            continuation: continuations.head,
            value,
            morphism: closure
          };
          continuations = continuations.tail;
        }
        inputs = { state };
        continue;
      }
      case "resume": {
        const { continuation, value, morphism } = closure;
        const { state } = inputs;
        closure = continuation;
        inputs = { value, state, morphism };
        continue;
      }
      case "cons": {
        const {
          value,
          state: { result, continuations },
          morphism
        } = inputs;
        closure = morphism;
        inputs = {
          state: {
            result: {
              success: true,
              values: {
                head: value,
                tail: result.success ? result.values : null
              }
            },
            continuations
          }
        };
        continue;
      }
      // no default
    }
  }

  return inputs.state;
};

const cons = { case: "cons" };

const empty = { result: { success: false, errors: null }, continuations: null };

const identity = { case: "identity" };

const begin = (parser) =>
  apply({
    closure: parser,
    inputs: { continuation: cons, state: empty, morphism: identity }
  });

const next = (continuations, value) =>
  apply({
    closure: { case: "concat", continuations },
    inputs: { value, state: empty, morphism: identity }
  });

// What the suspended reads are waiting for, i.e. the labels given to `read`.
const expectations = (continuations) => {
  const labels = new Set();
  for (let list = continuations; list !== null; list = list.tail)
    if (list.head.label !== null) labels.add(list.head.label);
  return [...labels];
};

export {
  pure,
  bind,
  map,
  alt,
  pack,
  fail,
  read,
  fix,
  begin,
  next,
  expectations
};
