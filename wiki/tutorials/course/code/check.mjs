// Runs every claim which the course makes about its code: node check.mjs
import assert from "node:assert/strict";
import * as one from "./01-list-of-successes.mjs";
import * as two from "./02-recursion.mjs";
import * as three from "./03-one-token-at-a-time.mjs";
import * as four from "./04-continuations.mjs";
import * as five from "./05-left-recursion.mjs";
import * as six from "./06-empty-values.mjs";
import * as seven from "./07-scopes.mjs";
import * as eight from "./08-next-branch.mjs";
import * as nine from "./09-defunctionalized.mjs";
import * as ten from "./10-shared-entries.mjs";

const check = (name, body) => {
  body();
  console.log(`ok - ${name}`);
};

// Chapters 8 to 10 have linked lists and no `char` or `parse`. Add them.
const array = (list) => (list === null ? [] : [list.head, ...array(list.tail)]);
const complete = (engine) => ({
  ...engine,
  char: (expected) =>
    engine.read((received) =>
      received === expected ? engine.pure(received) : engine.fail(expected)
    ),
  parse: (parser, input) => {
    let state = engine.begin(parser);
    for (const token of input) {
      if (state.continuations === null) return [];
      state = engine.next(state.continuations, token);
    }
    return state.result.success ? array(state.result.values) : [];
  }
});

const engines = {
  5: five,
  6: six,
  7: seven,
  8: complete(eight),
  9: complete(nine),
  10: complete(ten)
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

for (const name of [6, 7, 8, 9, 10])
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

for (const name of [7, 8, 9, 10])
  check(`${name}: a grammar which has thrown once can be used again`, () => {
    const engine = engines[name];
    const { control, s } = brittle(engine);
    assert.throws(() => engine.parse(s, "b"), /broken/u);
    control.broken = false;
    assert.deepEqual(engine.parse(s, "b"), ["ab"]);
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
