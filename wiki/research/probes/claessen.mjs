// How close is our engine to the last parser of "Parallel Parsing Processes"?
// 1. Runs figure 2 of the paper beside the engine, token by token.
// 2. Checks the laws L1 to L10 of the paper on the engine, with and without errors.
import * as engine from "../../../src/parsers.js";

// Figure 2. The datatype P' is { tag }. `parse'` is split into steps, because the
// paper takes the whole input, and we want to look between the tokens.
const FAIL = { tag: "Fail" };
const symbolBind = (f) => ({ tag: "SymbolBind", f });
const returnPlus = (x, p) => ({ tag: "ReturnPlus", x, p });
const merge = (p, q) => {
  if (p.tag === "SymbolBind" && q.tag === "SymbolBind")
    return symbolBind((c) => merge(p.f(c), q.f(c)));
  if (p.tag === "Fail") return q;
  if (q.tag === "Fail") return p;
  if (p.tag === "ReturnPlus") return returnPlus(p.x, merge(p.p, q));
  return returnPlus(q.x, merge(p, q.p));
};
const paper = {
  symbol: (k) => symbolBind(k),
  fail: () => FAIL,
  plus: (p, q) => (k) => merge(p(k), q(k)),
  unit: (x) => (k) => k(x),
  bind: (p, f) => (k) => p((x) => f(x)(k)),
  run: (p, input) => {
    const history = [];
    let state = p((x) => returnPlus(x, FAIL));
    for (let i = 0; ; i += 1) {
      const values = [];
      for (; state.tag === "ReturnPlus"; state = state.p) values.push(state.x);
      history.push([values.sort(), state.tag === "SymbolBind"]);
      if (i === input.length || state.tag === "Fail") return history;
      state = state.f(input[i]);
    }
  }
};

const array = (list) => (list === null ? [] : [list.head, ...array(list.tail)]);
const ours = {
  symbol: engine.read(engine.pure),
  fail: engine.fail("error"),
  plus: engine.alt,
  unit: engine.pure,
  bind: engine.bind,
  run: (parser, input, errors = false) => {
    const history = [];
    let { result, continuations } = engine.begin(parser);
    for (let i = 0; ; i += 1) {
      const values = result.success ? array(result.values).sort() : [];
      const entry = [values, continuations !== null];
      if (errors) entry.push(result.success ? 0 : array(result.errors).length);
      history.push(entry);
      if (i === input.length || continuations === null) return history;
      ({ result, continuations } = engine.next(continuations, input[i]));
    }
  }
};

let seed = 7;
const random = (n) => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
  return (seed >>> 16) % n;
};
const shape = (depth) => {
  const kind = random(depth === 0 ? 4 : 8);
  if (kind === 0) return ["unit", String(random(3))];
  if (kind === 1) return ["fail"];
  if (kind < 4) return ["token", "ab"[random(2)]];
  return [kind < 6 ? "bind" : "plus", shape(depth - 1), shape(depth - 1)];
};
const build = (api, [kind, x, y]) => {
  if (kind === "unit") return api.unit(x);
  if (kind === "fail") return api.fail;
  if (kind === "token")
    return api.bind(api.symbol, (t) => (t === x ? api.unit(t) : api.fail));
  if (kind === "plus") return api.plus(build(api, x), build(api, y));
  return api.bind(build(api, x), then(api, y));
};
// The second parser depends on the value of the first, as `bind` allows.
const then = (api, tree) => (a) =>
  api.bind(build(api, tree), (b) =>
    (a + b).length > 6 ? api.fail : api.unit(a + b)
  );

const parsers = 20_000;
let different = 0;
let found = 0;
const inputOf = () => Array.from({ length: 5 }, () => "ab"[random(2)]);
for (let i = 0; i < parsers; i += 1) {
  const tree = shape(5);
  const input = inputOf();
  const a = paper.run(build(paper, tree), input);
  const b = ours.run(build(ours, tree), input);
  found += a.reduce((sum, [values]) => sum + values.length, 0);
  if (JSON.stringify(a) !== JSON.stringify(b)) different += 1;
}
console.log("figure 2:", { parsers, found, different });

const { symbol, fail, unit, bind } = ours;
const plus = engine.alt;
const laws = {
  L1: ({ x, k }) => [bind(unit(x), k), k(x)],
  L2: ({ p }) => [bind(p, unit), p],
  L3: ({ p, k, l }) => [bind(bind(p, l), k), bind(p, (x) => bind(l(x), k))],
  L4: ({ k }) => [bind(fail, k), fail],
  L5: ({ p, q, k }) => [bind(plus(p, q), k), plus(bind(p, k), bind(q, k))],
  L6: ({ q }) => [plus(fail, q), q],
  L7: ({ p }) => [plus(p, fail), p],
  L8: ({ p, q, r }) => [plus(plus(p, q), r), plus(p, plus(q, r))],
  L9: ({ p, q }) => [plus(p, q), plus(q, p)],
  L10: ({ k, l }) => [
    plus(bind(symbol, k), bind(symbol, l)),
    bind(symbol, (c) => plus(k(c), l(c)))
  ]
};
const cases = 5000;
for (const [name, law] of Object.entries(laws)) {
  const broken = { values: 0, errors: 0 };
  for (let i = 0; i < cases; i += 1) {
    const [p, q, r] = [0, 0, 0].map(() => build(ours, shape(3)));
    const [k, l] = [0, 0].map(() => then(ours, shape(3)));
    const sides = law({ x: String(random(3)), p, q, r, k, l });
    const input = inputOf();
    const same = (errors) => {
      const [a, b] = sides.map((s) =>
        JSON.stringify(ours.run(s, input, errors))
      );
      return a === b;
    };
    if (!same(false)) broken.values += 1;
    if (!same(true)) broken.errors += 1;
  }
  console.log(name, broken);
}
