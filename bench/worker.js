// Runs one contender on one task. It works only when run.js asks it to.
import { isDeepStrictEqual } from "node:util";

import { load } from "./contenders/index.js";
import floor from "./contenders/handwritten.js";
import * as inputs from "./inputs.js";

const [name, task] = process.argv.slice(2);
const parser = await load(name);
const parse = parser[task];

const accepts = (input) => {
  try {
    parse(input);
    return true;
  } catch {
    return false;
  }
};

let sink;
const time = (input, count) => {
  const start = process.hrtime.bigint();
  for (let i = 0; i < count; i += 1) sink = parse(input);
  return Number(process.hrtime.bigint() - start) / 1e6;
};

const commands = {
  // Every contender must return the same value for every input, and must reject
  // the input when its last character is replaced or when something is appended.
  check: ({ size }) => {
    const input = inputs[task](size);
    if (!isDeepStrictEqual(parse(input), floor[task](input)))
      return `${name} returned a different ${task} value`;
    if (accepts(`${input.slice(0, -1)}+`) || accepts(`${input}]`))
      return `${name} accepted invalid ${task}`;
    return null;
  },
  // Repeats until the time is over. Returns the milliseconds of one parse.
  warm: ({ size, milliseconds, minimum }) => {
    const input = inputs[task](size);
    const start = performance.now();
    let count = 1;
    let elapsed = time(input, count);
    while (performance.now() - start < milliseconds) {
      if (elapsed < minimum) count *= 2;
      elapsed = time(input, count);
    }
    return elapsed / count;
  },
  sample: ({ size, count }) => time(inputs[task](size), count) / count
};

process.on("message", ({ command, ...rest }) => {
  process.send(commands[command](rest));
});
process.on("disconnect", () => {
  process.exit(sink === undefined ? 1 : 0);
});
process.send("ready");
