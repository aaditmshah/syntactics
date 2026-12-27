// Chapter 13. Labels every function given to the library with an item: a rule
// with a dot in it. Then the state of a parse can be read as an LR state.
import { begin, bind, fail, next, pure, read } from "./10-shared-entries.mjs";
import { array } from "./helpers.mjs";

const label = (arrow, item) => Object.assign(arrow, { item });

// A token parser which knows its own name.
export const token = (expected) =>
  read((received) => (received === expected ? pure(received) : fail(expected)));

// rule("E", "E + T", action, E, token("+"), T) is `map` with labels.
export const rule = (name, body, action, ...parsers) => {
  const symbols = body.split(" ");
  const item = (dot) =>
    [`${name} →`, ...symbols.slice(0, dot), "•", ...symbols.slice(dot)].join(
      " "
    );
  const iterate = (index, values) =>
    index === parsers.length
      ? pure(action(...values))
      : bind(
          parsers[index],
          label((value) => iterate(index + 1, [...values, value]), item(index))
        );
  return iterate(0, []);
};

// The items which wait for a token. `continuation` skips the arrow of `read`.
export const reading = ({ continuations }) =>
  array(continuations).map(({ continuation }) => continuation.arrow.item);

// The items which are alive, grouped by the position at which they were created.
// Call it once after every token. It remembers when it first saw a record.
export const tracker = () => {
  const born = new WeakMap();
  return ({ continuations }, position) => {
    const levels = new Map();
    const seen = new Set();
    const records = array(continuations);
    for (const record of records) {
      if (seen.has(record)) continue;
      seen.add(record);
      if (!born.has(record)) born.set(record, position);
      if (record.case === "reduce")
        records.push(...array(record.continuations));
      if (record.case !== "compose") continue;
      records.push(record.continuation);
      const { item } = record.arrow;
      if (item === undefined) continue;
      const level = born.get(record);
      levels.set(level, (levels.get(level) ?? new Set()).add(item));
    }
    return [...levels]
      .sort(([a], [b]) => b - a)
      .map(([level, items]) => ({ position: level, items: [...items] }));
  };
};

export const watchItems = (parser, input) => {
  const track = tracker();
  const print = (label, state, position) => {
    const { result } = state;
    const values = result.success ? array(result.values) : [];
    console.log(`${label}: results ${JSON.stringify(values)}`);
    for (const { position: level, items } of track(state, position))
      console.log(`  ${level}: ${items.join(" | ")}`);
  };
  let state = begin(parser);
  let position = 0;
  print("start", state, position);
  for (const symbol of input) {
    state = next(state.continuations, symbol);
    position += 1;
    print(`after ${symbol}`, state, position);
  }
};
