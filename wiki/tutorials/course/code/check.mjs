// Runs every claim which the course makes about its code: node check.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import * as one from "./01-list-of-successes.mjs";
import * as two from "./02-recursion.mjs";
import * as three from "./03-one-token-at-a-time.mjs";
import * as four from "./04-continuations.mjs";
import * as five from "./05-left-recursion.mjs";
import * as six from "./06-empty-values.mjs";
import * as offices from "./07-offices.mjs";
import * as seven from "./07-scopes.mjs";
import * as errors from "./07b-errors.mjs";
import * as eight from "./08-next-branch.mjs";
import * as nine from "./09-defunctionalized.mjs";
import * as ten from "./10-shared-entries.mjs";
import { checkProse } from "./check-prose.mjs";
import { array, complete } from "./helpers.mjs";
import { copy, generate } from "./machine-engine.mjs";
import { rule, token as tokenOf, tracker } from "./13-items.mjs";

const check = (name, body) => {
  const count = body();
  console.log(`ok - ${name}${count === undefined ? "" : ` (${count})`}`);
};

const engines = {
  "5": five,
  "6": six,
  "7": seven,
  "7, step 1": offices,
  "7b": complete(errors),
  "8": complete(eight),
  "9": complete(nine),
  "10": complete(ten)
};

check("1: finds every way of reading a beginning of the input", () => {
  const { alt, char, map, pure, parse } = one;
  const ab = map((a, b) => a + b, char("a"), alt(char("b"), pure("")));
  assert.deepEqual(ab("abc"), [
    ["ab", "c"],
    ["a", "bc"]
  ]);
  assert.deepEqual(parse(ab, "ab"), ["ab"]);
});

check("2: right recursion works and left recursion overflows", () => {
  assert.deepEqual(two.parse(two.right, "1,1,1"), ["(1,(1,1))"]);
  assert.throws(() => two.parse(two.left, "1,1,1"), RangeError);
});

check("3: reads incrementally, but nested binds repeat work", () => {
  const { bind, char, pure, next } = three;
  const nest = (depth) =>
    depth === 0 ? char("a") : bind(nest(depth - 1), () => char("a"));
  const count = (depth) => {
    bind.count = 0;
    let state = nest(depth);
    for (let i = 0; i <= depth; i += 1) state = next(state, "a");
    assert.equal(state.values.length, 1);
    return bind.count;
  };
  assert.deepEqual([4, 8, 16].map(count), [10, 36, 136]);
  assert.deepEqual(three.parse(pure(1), ""), [1]);
});

const list = ({ fix, alt, char, map }) =>
  fix({
    list: ({ list }) =>
      alt(
        char("1"),
        map((x, _, y) => `(${x},${y})`, list, char(","), char("1"))
      )
  }).list;

for (const [name, engine] of Object.entries(engines))
  check(`${name}: left recursion works`, () => {
    assert.deepEqual(engine.parse(list(engine), "1,1,1"), ["((1,1),1)"]);
  });

const bs = ({ fix, alt, char, map, pure }, flipped) => {
  const more = (parser) => map((x, y) => x + y, parser, char("b"));
  return fix({
    bs: ({ bs }) =>
      flipped ? alt(more(bs), pure("")) : alt(pure(""), more(bs))
  }).bs;
};

check("5: loses an empty value which arrives before a consumer", () => {
  assert.deepEqual(five.parse(bs(five, false), "bb"), []);
  assert.deepEqual(five.parse(bs(five, true), "bb"), ["bb"]);
});

for (const name of [6, "7, step 1", 7, "7b", 8, 9, 10])
  check(`${name}: keeps empty values in either order`, () => {
    const engine = engines[name];
    assert.deepEqual(engine.parse(bs(engine, false), "bb"), ["bb"]);
    assert.deepEqual(engine.parse(bs(engine, true), "bb"), ["bb"]);
  });

const brittle = ({ fix, alt, char, map, pure }) => {
  const control = { broken: true };
  const { s } = fix({
    s: ({ s }) =>
      alt(
        map((x, y) => x + y, s, char("b")),
        map(() => {
          if (control.broken) throw new Error("broken");
          return "a";
        }, pure(null))
      )
  });
  return { control, s };
};

check("6: a grammar which has thrown once is broken for ever", () => {
  const { control, s } = brittle(six);
  assert.throws(() => six.parse(s, "b"), /broken/u);
  control.broken = false;
  assert.deepEqual(six.parse(s, "b"), []);
});

for (const name of ["7, step 1", 7, "7b", 8, 9, 10])
  check(`${name}: a grammar which has thrown once can be used again`, () => {
    const engine = engines[name];
    const { control, s } = brittle(engine);
    assert.throws(() => engine.parse(s, "b"), /broken/u);
    control.broken = false;
    assert.deepEqual(engine.parse(s, "b"), ["ab"]);
  });

const nested = (engine) => {
  const { alt, bind, char, fix, parse, pure } = engine;
  let inner = null;
  const grammar = fix({
    s: () =>
      alt(
        char("n"),
        bind(pure(null), () => {
          if (inner === null) {
            inner = [];
            inner = parse(grammar.s, "n");
          }
          return char("m");
        })
      )
  });
  return { outer: parse(grammar.s, "n"), inner };
};

for (const name of ["7, step 1", 7, "7b", 8, 9, 10])
  check(`${name}: a parse inside a parse doesn't disturb it`, () => {
    assert.deepEqual(nested(engines[name]), { outer: ["n"], inner: ["n"] });
  });

const many = ({ alt, pure }) =>
  alt(...Array.from({ length: 100_000 }, () => pure(1)));

check(
  "8: still overflows the stack, because JavaScript keeps tail calls",
  () => {
    assert.throws(() => eight.begin(many(eight)), RangeError);
  }
);

for (const name of [9, 10])
  check(`${name}: never overflows the stack`, () => {
    const { begin } = engines[name];
    assert.equal(begin(many(engines[name])).result.success, true);
  });

const threads = (engine, depth) => {
  const { alt, char, map, fix, begin, next } = engine;
  const { x } = fix({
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
  });
  let state = begin(x);
  for (let i = 0; i < depth; i += 1) state = next(state.continuations, "(");
  return array(state.continuations).length;
};

check("9: siblings double the threads, and 10: they're shared", () => {
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => threads(engines[9], n)),
    [8, 16, 32, 64]
  );
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => threads(engines[10], n)),
    [2, 2, 2, 2]
  );
});

// Random grammars. Every rule goes through `map`, which counts. Hence, a parse
// which would never end throws instead.
const random = (seed) => {
  let state = seed;
  return (limit) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return (state >>> 16) % limit;
  };
};

const names = ["s", "t", "u"];

const randomGrammar = (pick) =>
  Object.fromEntries(
    names.map((name) => [
      name,
      Array.from({ length: 1 + pick(3) }, () =>
        Array.from({ length: pick(4) }, () => [..."ab", ...names][pick(5)])
      )
    ])
  );

const build = ({ alt, char, fix, map }, grammar, budget) =>
  fix(
    Object.fromEntries(
      names.map((name) => [
        name,
        (parsers) => {
          budget.spend();
          return alt(
            ...grammar[name].map((body, index) =>
              map((...values) => {
                budget.spend();
                return `${name}${index}(${values.join("")})`;
              }, ...body.map((symbol) => parsers[symbol] ?? char(symbol)))
            )
          );
        }
      ])
    )
  ).s;

const inputs = [""];
for (const input of inputs)
  if (input.length < 4) inputs.push(`${input}a`, `${input}b`);

// Everything which can be observed at every position, or null if it's too much.
const history = (engine, grammar, input, view) => {
  let left = 400;
  const budget = {
    spend: () => {
      left -= 1;
      if (left < 0) throw new RangeError("budget");
    }
  };
  try {
    let state = engine.begin(build(engine, grammar, budget));
    const states = [view(state)];
    for (const token of input) {
      const waiting = state.reads ?? state.continuations;
      if (waiting === null || waiting.length === 0) break;
      state = engine.next(waiting, token);
      states.push(view(state));
    }
    return states;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
};

const values = (state) =>
  state.values ?? (state.result.success ? array(state.result.values) : []);

const everything = ({ result, continuations }) => ({
  result,
  waiting: array(continuations).length
});

const compare = (first, second, view) => {
  const pick = random(2026);
  let compared = 0;
  for (let i = 0; i < 200; i += 1) {
    const grammar = randomGrammar(pick);
    for (const input of inputs) {
      const expected = history(engines[first], grammar, input, view);
      const actual = history(engines[second], grammar, input, view);
      if (expected === null || actual === null) continue;
      assert.deepEqual(actual, expected, JSON.stringify({ grammar, input }));
      compared += 1;
    }
  }
  assert.ok(compared > 4000);
  return compared;
};

check("6 and 7: the same results for random grammars", () => {
  return compare(6, 7, values);
});

check("7, step 1 and step 2: the same results for random grammars", () => {
  return compare("7, step 1", 7, values);
});

check("7 and 7b: the same results, in another order", () => {
  return compare(7, "7b", (state) => values(state).sort());
});

for (const [first, second] of [
  ["7b", 8],
  [8, 9]
])
  check(`${first} and ${second}: the same history, in the same order`, () => {
    return compare(first, second, everything);
  });

check("9 and 10: the same results, possibly in another order", () => {
  return compare(9, 10, (state) => values(state).sort());
});

// A textbook LR(0) parser for the grammar of chapter 13. It needs no lookahead,
// because the only state with a choice is the one which accepts.
const productions = [
  ["E", ["T"]],
  ["E", ["E", "+", "T"]],
  ["T", ["n"]],
  ["T", ["(", "E", ")"]]
];

const closure = (kernel) => {
  const items = [...kernel];
  for (const [index, dot] of items) {
    const symbol = productions[index][1][dot];
    for (const [other, [name]] of productions.entries())
      if (name === symbol && !items.some(([i, d]) => i === other && d === 0))
        items.push([other, 0]);
  }
  return items;
};

const goto = (items, symbol) =>
  closure(
    items
      .filter(([index, dot]) => productions[index][1][dot] === symbol)
      .map(([index, dot]) => [index, dot + 1])
  );

const complete0 = ([index, dot]) => dot === productions[index][1].length;

const print = ([index, dot]) => {
  const [name, body] = productions[index];
  return [`${name} →`, ...body.slice(0, dot), "•", ...body.slice(dot)].join(
    " "
  );
};

const textbook = (stack, symbol) => {
  let states = [...stack, goto(stack.at(-1), symbol)];
  for (;;) {
    const done = states.at(-1).find(complete0);
    if (done === undefined) return states;
    const [name, body] = productions[done[0]];
    states = states.slice(0, -body.length);
    states.push(goto(states.at(-1), name));
  }
};

check("13: the items of a step are the items of an LR(0) state", () => {
  const { alt, begin, fix, next } = ten;
  const first = (value) => value;
  const { e } = fix({
    e: ({ e, t }) =>
      alt(
        rule("E", "T", first, t),
        rule("E", "E + T", first, e, tokenOf("+"), t)
      ),
    t: ({ e }) =>
      alt(
        rule("T", "n", first, tokenOf("n")),
        rule("T", "( E )", first, tokenOf("("), e, tokenOf(")"))
      )
  });
  let compared = 0;
  const explore = (input) => {
    let state = begin(e);
    let stack = [
      closure([
        [0, 0],
        [1, 0]
      ])
    ];
    const track = tracker();
    track(state, 0);
    for (const [index, symbol] of [...input].entries()) {
      state = next(state.continuations, symbol);
      if (state.continuations === null) return;
      stack = textbook(stack, symbol);
      const [{ position, items }] = track(state, index + 1);
      assert.equal(position, index + 1);
      assert.deepEqual([...items].sort(), stack.at(-1).map(print).sort());
    }
    compared += 1;
    if (input.length < 7)
      for (const symbol of "n+()") explore(`${input}${symbol}`);
  };
  explore("");
  assert.ok(compared > 100);
  return compared;
});

const machineEngine = await readFile(copy, "utf8");
const machineModel = await readFile(
  new URL("../machine/model.js", import.meta.url),
  "utf8"
);
const generated = await generate();

check("The machine has the engine of the library", () => {
  assert.equal(
    machineEngine,
    generated,
    "Run node machine-engine.mjs to renew the copy."
  );
});

check("The machine shows the traces of chapters 5 and 6", () => {
  const { observe, readGrammar } = vm.runInNewContext(
    `${machineEngine}${machineModel}({ observe, readGrammar });`
  );
  const show = (card) =>
    card === null
      ? "result"
      : card.body.map((s, i) => (i === card.dot ? `•${s}` : s)).join(" ");
  const trace = (grammar, input) =>
    observe(readGrammar(grammar), input).map((column) => [
      column.found.map(({ rule, from }) => `${rule} ${from}`).join("; "),
      column.desks
        .map(({ name, cards }) => `${name}: ${cards.map(show).join("; ")}`)
        .join("; "),
      column.reads.map(show).join("; "),
      column.results
    ]);
  assert.deepEqual(
    [...trace("list → 1 | list , 1", "1,1")].map((row) => [...row]),
    [
      ["", "list: result; •list , 1", "•1", 0],
      ["list → 1 0", "", "list •, 1", 1],
      ["", "", "list , •1", 0],
      ["list → list , 1 0", "", "list •, 1", 1]
    ]
  );
  assert.deepEqual(
    [...trace("bs → ε | bs b", "b")].map((row) => [...row]),
    [
      ["bs → ε 0", "bs: result; •bs b", "bs •b", 1],
      ["bs → bs b 0", "", "bs •b", 1]
    ]
  );
  // The grammar on which version 1.0.1 ran for ever, and one that is cyclic.
  assert.equal(trace("A → ε | A A x", "xx").at(-1).at(-1), 2);
  assert.throws(() => trace("a → a | x", "x"), /without a token/u);
});

await checkProse();
