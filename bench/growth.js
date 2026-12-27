// Shows how the time grows on grammars which are hard for this family of
// parsers. Usage: npm run growth [-- /path/to/engine.mjs]
import { load } from "./contenders/nearley.js";
import { engines, loadSyntactics, toURL } from "./contenders/syntactics.js";

const paths = process.argv.slice(2);
const libraries = {
  "syntactics": await loadSyntactics(engines.current),
  "syntactics v1.0.1": await loadSyntactics(engines.old)
};
for (const path of paths) libraries[path] = await loadSyntactics(toURL(path));

// The value of every parse is the number of tokens. An ambiguous parse has many
// equal values, and the first one is checked.
const grammars = {
  "left recursion, S -> S a | a": {
    sizes: [1000, 2000, 4000],
    input: (n) => "a".repeat(n),
    rules: ({ map, alt, fix }, char) =>
      fix({
        s: ({ s }) =>
          alt(
            char("a"),
            map((x, y) => x + y, s, char("a"))
          )
      }).s,
    nearley: `s -> "a" {% () => 1 %} | s "a" {% (d) => d[0] + 1 %}`
  },
  "right recursion, S -> a S | a": {
    sizes: [500, 1000, 2000],
    input: (n) => "a".repeat(n),
    rules: ({ map, alt, fix }, char) =>
      fix({
        s: ({ s }) =>
          alt(
            char("a"),
            map((x, y) => x + y, char("a"), s)
          )
      }).s,
    nearley: `s -> "a" {% () => 1 %} | "a" s {% (d) => d[1] + 1 %}`
  },
  "nested parentheses, X -> Y | Y + X ; Y -> a | ( X )": {
    sizes: [8, 11, 14],
    input: (n) => `${"(".repeat(n)}a${")".repeat(n)}`,
    rules: ({ map, alt, fix }, char) =>
      fix({
        x: ({ x, y }) =>
          alt(
            y,
            map((a, b, c) => a + b + c, y, char("+"), x)
          ),
        y: ({ x }) =>
          alt(
            char("a"),
            map((a, b, c) => a + b + c, char("("), x, char(")"))
          )
      }).x,
    nearley: `
      x -> y {% id %} | y "+" x {% (d) => d[0] + 1 + d[2] %}
      y -> "a" {% () => 1 %} | "(" x ")" {% (d) => d[1] + 2 %}`
  },
  "ambiguity, S -> S S | a": {
    sizes: [7, 9, 11],
    input: (n) => "a".repeat(n),
    rules: ({ map, alt, fix }, char) =>
      fix({
        s: ({ s }) =>
          alt(
            char("a"),
            map((x, y) => x + y, s, s)
          )
      }).s,
    nearley: `s -> "a" {% () => 1 %} | s s {% (d) => d[0] + d[1] %}`
  }
};

const run =
  ({ begin, next }, parser) =>
  (input) => {
    let state = begin(parser);
    for (const char of input) state = next(state.continuations, char);
    return state.result.values.head;
  };

const median = (action) => {
  const samples = [];
  const start = performance.now();
  // Every cell gets at least 5 samples and at most 200.
  while (
    samples.length < 5 ||
    (samples.length < 200 && performance.now() - start < 300)
  ) {
    const before = performance.now();
    action();
    samples.push(performance.now() - before);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)];
};

for (const [title, grammar] of Object.entries(grammars)) {
  const { sizes, input, rules } = grammar;
  const contenders = Object.entries(libraries).map(([name, { engine }]) => {
    const { pure, fail, read } = engine;
    const char = (c) => read((r) => (r === c ? pure(1) : fail(c)));
    return [name, run(engine, rules(engine, char))];
  });
  contenders.push(["nearley", load(grammar.nearley, undefined, true)]);
  console.log(`\n### ${title}\n`);
  console.log(`| n | ${sizes.join(" | ")} |`);
  console.log(`| --- |${" ---: |".repeat(sizes.length)}`);
  for (const [name, parse] of contenders) {
    const times = sizes.map((n) => {
      const text = input(n);
      if (parse(text) !== text.length) throw new Error(`${name}: wrong value`);
      return median(() => parse(text)).toPrecision(3);
    });
    console.log(`| ${name} | ${times.join(" | ")} |`);
  }
}

// src/json.ts copies the array for every element.
console.log("\n### wide JSON arrays, [0,0,...], in milliseconds\n");
const widths = [1000, 4000, 16_000];
console.log(`| elements | ${widths.join(" | ")} |`);
console.log(`| --- |${" ---: |".repeat(widths.length)}`);
for (const [name, { json }] of Object.entries(libraries)) {
  const times = widths.map((n) => {
    const text = JSON.stringify(Array.from({ length: n }).fill(0));
    if (json(text).length !== n) throw new Error(`${name}: wrong value`);
    return median(() => json(text)).toPrecision(3);
  });
  console.log(`| ${name} | ${times.join(" | ")} |`);
}
