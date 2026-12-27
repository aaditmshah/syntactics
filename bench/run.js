// Usage: npm start [-- --seconds=50] [-- --only=name,name] [-- --out=file.json]
//        npm run check
// A name which isn't a contender is the absolute path of an engine.
import { fork } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

import { names } from "./contenders/index.js";
import * as inputs from "./inputs.js";

const options = Object.fromEntries(
  process.argv.slice(2).map((argument) => {
    const [name, ...value] = argument.replace(/^--/, "").split("=");
    return [name, value.length === 0 ? true : value.join("=")];
  })
);
const seconds = Number(options.seconds ?? 50);
const chosen = options.only ? options.only.split(",") : names;
const tasks = ["json", "arithmetic"];
const sizes = [1000, 8000, 64_000];

// Every contender has one process per task, so that the type feedback, the
// inline caches and the garbage of one parser can't affect another. Only one
// process works at a time.
const file = fileURLToPath(new URL("worker.js", import.meta.url));
const start = async (name, task) => {
  // Ohm evaluates the left-recursive tree recursively. At the largest size that's
  // close to the default limit of the stack, and sometimes over it.
  const execArgv = [...process.execArgv, "--stack-size=3900"];
  const child = fork(file, [name, task], { execArgv });
  child.on("exit", (code) => {
    if (code) throw new Error(`${name} exited with ${code}`);
  });
  await once(child, "message");
  return async (command, rest) => {
    child.send({ command, ...rest });
    const [answer] = await once(child, "message");
    return answer;
  };
};

const cells = [];
for (const task of tasks)
  for (const name of chosen) {
    const ask = await start(name, task);
    for (const size of sizes) {
      const { length } = inputs[task](size);
      cells.push({ task, size, name, length, ask, samples: [] });
    }
  }

// 1. Check the values.
for (const { ask, size } of cells) {
  const problem = await ask("check", { size });
  if (problem !== null) throw new Error(problem);
}
console.log(`Checked ${cells.length} cells: all the values are equal.`);
if (options.check) process.exit(0);

// 2. Warm up, and find out how many parses make a sample long enough to time.
const minimum = 4;
const budget = (seconds * 1000) / cells.length;
for (const cell of cells) {
  const estimate = await cell.ask("warm", {
    size: cell.size,
    milliseconds: budget * 0.3,
    minimum
  });
  cell.count = Math.max(1, Math.ceil(minimum / estimate));
  const cost = cell.count * estimate;
  cell.wanted = Math.min(60, Math.max(7, Math.floor((budget * 0.6) / cost)));
}

// 3. Interleave: every round takes one sample of every cell, in a new order, so
// that noise from the rest of the machine falls on everyone.
const load = os.loadavg();
let seed = 1;
const shuffle = (array) => {
  for (let i = array.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const j = (seed >> 8) % (i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};
const rounds = 60;
for (let round = 0; round < rounds; round += 1)
  // Spread the samples of the slow contenders over all the rounds.
  for (const cell of shuffle([...cells]))
    if (
      Math.floor(((round + 1) * cell.wanted) / rounds) >
      Math.floor((round * cell.wanted) / rounds)
    )
      cell.samples.push(
        await cell.ask("sample", { size: cell.size, count: cell.count })
      );

// 4. Report the median and the quartiles.
const quantile = (sorted, q) => {
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
};
const digits = (x) => (x >= 100 ? x.toFixed(0) : x.toPrecision(3));
const results = cells.map(({ task, size, name, length, samples }) => {
  const sorted = [...samples].sort((a, b) => a - b);
  const [q1, median, q3] = [0.25, 0.5, 0.75].map((q) => quantile(sorted, q));
  return {
    task,
    size,
    name,
    length,
    samples: sorted.length,
    min: sorted[0],
    q1,
    median,
    q3,
    max: sorted.at(-1)
  };
});

const [cpu] = os.cpus();
const machine = {
  node: process.version,
  v8: process.versions.v8,
  cpu: cpu.model,
  cores: os.cpus().length,
  platform: `${os.platform()} ${os.arch()}`,
  loadBefore: load,
  loadAfter: os.loadavg(),
  date: new Date().toISOString(),
  seconds: performance.now() / 1000
};
console.log(machine);

for (const task of tasks) {
  const rows = results.filter((result) => result.task === task);
  const lengths = [...new Set(rows.map(({ length }) => length))];
  console.log(`\n### ${task}: milliseconds per parse, median [quartiles]\n`);
  console.log(
    `| Contender | ${lengths
      .map((n) => `${n} chars`)
      .join(" | ")} | M chars/s | Growth |`
  );
  console.log(`| --- |${" ---: |".repeat(lengths.length + 2)}`);
  for (const name of chosen) {
    const row = rows.filter((result) => result.name === name);
    const last = row.at(-1);
    const previous = row.at(-2);
    // The exponent k in time ~ n^k, between the two largest sizes.
    const growth =
      Math.log(last.median / previous.median) /
      Math.log(last.length / previous.length);
    const times = row.map(
      ({ q1, median, q3 }) => `${digits(median)} [${digits(q1)}, ${digits(q3)}]`
    );
    // Millions of characters per second, at the largest size.
    const speed = last.length / last.median / 1000;
    console.log(
      `| ${name} | ${times.join(" | ")} | ${digits(speed)} | ${growth.toFixed(
        2
      )} |`
    );
  }
}
if (options.out)
  writeFileSync(options.out, JSON.stringify({ machine, results }, null, 2));
process.exit(0);
