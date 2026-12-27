// An arrow continues an older state of the same parse during a step. Then `pack`
// can return two forests for one span: node pack-reentrancy.mjs
import {
  alt,
  begin,
  fail,
  fix,
  map,
  next,
  pack,
  pure,
  read
} from "../../../src/parsers.js";

const letter = read((token) => (token === "a" ? pure("a") : fail("a")));

// Continues the state after `aa` again when the given arrow call happens.
const alternatives = (interrupted) => {
  let interrupt = () => {};
  const { s } = fix({
    s: ({ s }) =>
      pack(
        alt(
          letter,
          map(
            (left, right) => {
              interrupt();
              return { left, right };
            },
            s,
            s
          )
        )
      )
  });
  const { continuations } = next(
    next(begin(s).continuations, "a").continuations,
    "a"
  );
  let calls = 0;
  interrupt = () => {
    if (calls++ === interrupted) next(continuations, "a");
  };
  const counts = [];
  let list = next(continuations, "a").result.values;
  for (; list !== null; list = list.tail)
    counts.push(list.head.alternatives.length);
  return counts;
};

console.log("not interrupted", alternatives(-1));
for (const call of [0, 1, 2]) console.log("at call", call, alternatives(call));
