// The measurements of wiki/explanation/parsing-landscape.md, on both engines.
//
//   node --max-old-space-size=900 wiki/research/probes/landscape.mjs
//
// Times are the median of three runs, after one run which isn't counted. The slope
// is the exponent of n between the last two sizes, so 2 means quadratic.
import * as now from "../../../src/parsers.js";
import * as old from "./engine-v1.0.1.mjs";

const median = (task) => {
  task();
  const times = [];
  for (let run = 0; run < 3; run += 1) {
    const start = performance.now();
    task();
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[1];
};

const show = (label, sizes, measure) => {
  const times = sizes.map((size) => measure(size));
  const slope =
    Math.log(times.at(-1) / times.at(-2)) /
    Math.log(sizes.at(-1) / sizes.at(-2));
  const cells = sizes.map((size, i) => `${size}: ${times[i].toFixed(1)} ms`);
  console.log(
    `${label.padEnd(30)} ${cells.join(", ")} (slope ${slope.toFixed(1)})`
  );
};

const length = (list) => {
  let count = 0;
  for (let rest = list; rest !== null; rest = rest.tail) count += 1;
  return count;
};

// How often the grammar's own functions are called. Unlike a time, it's exact.
let calls = 0;

const library = ({ pure, map, alt, fail, read, begin, next, ...rest }) => {
  const char = (c) => read((t) => (t === c ? pure(c) : fail(c)));
  const node = (...parts) => {
    calls += 1;
    return parts;
  };
  const rule = (...parsers) => map(node, ...parsers);
  // Returns the last state, or null if a token was rejected.
  const run = (parser, input) => {
    let state = begin(parser);
    for (const token of input) {
      if (state.continuations === null) return null;
      state = next(state.continuations, token);
    }
    return state;
  };
  const results = (parser, input) => {
    const state = run(parser, input);
    return state?.result.success ? length(state.result.values) : 0;
  };
  const threads = (parser, input) =>
    length(run(parser, input)?.continuations ?? null);
  return { pure, map, alt, char, rule, run, results, threads, ...rest };
};

const engines = { "v1.0.1": library(old), "now": library(now) };

const grammars = ({ fix, alt, pure, char, rule }) => ({
  right: fix({
    X: ({ X, Y }) => alt(Y, rule(Y, char("+"), X)),
    Y: ({ X }) => alt(char("a"), rule(char("("), X, char(")")))
  }).X,
  left: fix({
    X: ({ X, Y }) => alt(Y, rule(X, char("+"), Y)),
    Y: ({ X }) => alt(char("a"), rule(char("("), X, char(")")))
  }).X,
  complete: fix({ S: ({ S }) => alt(char("a"), rule(char("a"), S)) }).S,
  incomplete: fix({ S: ({ S }) => alt(char("b"), rule(char("a"), S)) }).S,
  leftmost: fix({ S: ({ S }) => alt(char("a"), rule(S, char("a"))) }).S,
  brackets: fix({
    S: ({ S }) => alt(pure(null), rule(char("("), S, char(")"), S))
  }).S,
  palindrome: fix({
    S: ({ S }) =>
      alt(
        pure(null),
        rule(char("a"), S, char("a")),
        rule(char("b"), S, char("b"))
      )
  }).S,
  ambiguous: fix({ S: ({ S }) => alt(char("a"), rule(S, S)) }).S
});

const nested = (n) => `${"(".repeat(n)}a${")".repeat(n)}`;

for (const [name, engine] of Object.entries(engines)) {
  const { alt, bind, char, fix, map, rule, results, threads } = engine;
  const isOld = name === "v1.0.1";
  const g = grammars(engine);
  const time = (parser, input) =>
    median(() => {
      if (results(parser, input) === 0) throw new Error("rejected");
    });
  console.log(`\n# ${name}\n\n## Unambiguous grammars`);
  for (const [label, parser] of [
    ["X -> Y | Y + X", g.right],
    ["X -> Y | X + Y", g.left]
  ]) {
    const counts = [1, 2, 3, 12].map((n) => threads(parser, "(".repeat(n)));
    console.log(
      `${label}: threads after 1, 2, 3, 12 "(": ${counts.join(", ")}`
    );
    show(label, isOld ? [10, 14, 16] : [10, 14, 16, 1000, 2000, 4000], (n) =>
      time(parser, nested(n))
    );
  }
  const sizes = [2000, 4000, 8000];
  show("S -> a S | a", sizes, (n) => time(g.complete, "a".repeat(n)));
  show("S -> a S | b", sizes, (n) => time(g.incomplete, `${"a".repeat(n)}b`));
  show("S -> S a | a", sizes, (n) => time(g.leftmost, "a".repeat(n)));
  show("S -> ( S ) S | empty", [500, 1000, 2000], (n) =>
    time(g.brackets, "()".repeat(n / 2))
  );
  show("palindromes of a", [500, 1000, 2000], (n) =>
    time(g.palindrome, "a".repeat(n))
  );

  const work = (label, counted, inputOf, parser) => {
    const counts = counted.map((n) => {
      calls = 0;
      results(parser, inputOf(n));
      return calls;
    });
    const slope =
      Math.log(counts.at(-1) / counts.at(-2)) /
      Math.log(counted.at(-1) / counted.at(-2));
    const cells = counted.map((n, i) => `${n}: ${counts[i]}`).join(", ");
    console.log(`${label.padEnd(30)} ${cells} (slope ${slope.toFixed(2)})`);
  };
  console.log("\n## Unambiguous grammars: rules completed");
  const as = (n) => "a".repeat(n);
  work("S -> a S | a", [500, 1000, 2000], as, g.complete);
  work("S -> a S | b", [500, 1000, 2000], (n) => `${as(n)}b`, g.incomplete);
  work("S -> S a | a", [500, 1000, 2000], as, g.leftmost);
  work(
    "S -> ( S ) S | empty",
    [500, 1000, 2000],
    (n) => "()".repeat(n / 2),
    g.brackets
  );
  work("palindromes of a", [500, 1000, 2000], as, g.palindrome);

  console.log("\n## What isn't shared: threads for d = 4, 8, 12");
  const constant = (depth) => {
    let parser = char("1");
    for (let i = 0; i < depth; i += 1)
      parser = alt(parser, rule(parser, char("+"), char("1")));
    return parser;
  };
  // A nonterminal with a parameter, i.e. a function which returns a parser.
  const family = (remember) => {
    const known = new Map();
    const make = (depth) => {
      if (remember && known.has(depth)) return known.get(depth);
      const block = () => bind(char("("), () => make(depth + 1));
      const { S } = fix({
        S: () =>
          alt(
            char("a"),
            rule(block(), char(")")),
            rule(block(), char(")"), char("+"), char("a"))
          )
      });
      known.set(depth, S);
      return S;
    };
    return make(0);
  };
  const depths = [4, 8, 12];
  console.log(
    "constants, not from fix:",
    ...depths.map((d) => threads(constant(d), ""))
  );
  console.log(
    "a function of n:        ",
    ...depths.map((d) => threads(family(false), "(".repeat(d)))
  );
  console.log(
    "the same, remembered:   ",
    ...depths.map((d) => threads(family(true), "(".repeat(d)))
  );

  console.log("\n## Ambiguity: S -> S S | a, every result listed");
  console.log(
    "results for n = 9, 10, 11:",
    ...[9, 10, 11].map((n) => results(g.ambiguous, "a".repeat(n)))
  );
  show("accepted", [9, 10, 11], (n) => time(g.ambiguous, "a".repeat(n)));
  show("rejected by the last token", [9, 10, 11], (n) =>
    median(() => results(g.ambiguous, `${"a".repeat(n)}b`))
  );
  if (isOld) continue;

  console.log("\n## Ambiguity, packed");
  const { pack, pure } = engine;
  const a = char("a");
  const power = (k) =>
    fix({
      S: ({ S }) => pack(alt(a, rule(...Array.from({ length: k }, () => S))))
    }).S;
  const long = [25, 49, 97];
  show("S -> S S | a", [...long, 193], (n) => time(power(2), "a".repeat(n)));
  show("S -> S S S | a", long, (n) => time(power(3), "a".repeat(n)));
  show("S -> S S S S | a", [25, 49], (n) => time(power(4), "a".repeat(n)));
  const { S: binary } = fix({
    S: ({ S, Q }) => pack(alt(a, rule(Q, S))),
    Q: ({ P, S }) => pack(rule(P, S)),
    P: ({ S }) => pack(rule(S, S))
  });
  show("S S S S, a pack per prefix", long, (n) => time(binary, "a".repeat(n)));

  console.log("\n## Ambiguity, packed: rules completed");
  work("S -> S S | a", [...long, 193], as, power(2));
  work("S -> S S S | a", long, as, power(3));
  work("S -> S S S S | a", [25, 49], as, power(4));
  work("S S S S, a pack per prefix", [...long, 193], as, binary);

  console.log("\n## Cycles, packed (n = 24, 48)");
  const cycles = {
    "S -> S | a": fix({ S: ({ S }) => pack(alt(S, a)) }).S,
    "S -> S S | a | empty": fix({
      S: ({ S }) => pack(alt(rule(S, S), a, pure(null)))
    }).S,
    "S -> T, T -> S | a, pack in S": fix({
      S: ({ T }) => pack(T),
      T: ({ S }) => alt(S, a)
    }).S
  };
  for (const [label, parser] of Object.entries(cycles)) {
    const input = label.includes("empty") ? [24, 48] : [1];
    console.log(
      label,
      ...input.map(
        (n) =>
          `${results(parser, "a".repeat(n))} result, ${time(
            parser,
            "a".repeat(n)
          ).toFixed(1)} ms;`
      )
    );
  }

  console.log("\n## What a function sees inside a forest");
  const forest = engine.run(power(2), "aaaa").result.values.head;
  console.log("alternatives of aaaa at the end:", forest.alternatives.length);
  let early = null;
  engine.run(
    map((f) => {
      early = f.alternatives.length;
    }, power(2)),
    "aaaa"
  );
  console.log("alternatives of aaaa seen by map:", early);
  console.log(
    "one pack used twice outside of fix:",
    results(alt(pack(a), pack(a)), "a")
  );
}
