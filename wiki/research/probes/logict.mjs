// Is our engine an instance of the two-continuation monad of the LogicT paper?
// The first four definitions are SFKT from section 5.1 of the paper, unchanged. A
// computation is sk => fk => answer. The paper leaves the answer type open. Here
// it's State => State. Only `read` and the driver know that.
import * as engine from "../../../src/parsers.js";

const unit = (a) => (sk) => (fk) => sk(a)(fk);
const bind = (m, f) => (sk) => m((a) => f(a)(sk));
const mzero = () => (fk) => fk;
const mplus = (m1, m2) => (sk) => (fk) => m1(sk)(m2(sk)(fk));

const read = (f) => (sk) => (fk) => (state) =>
  fk({ ...state, reads: [...state.reads, (token) => f(token)(sk)] });

const empty = { values: [], reads: [] };
const identity = (state) => state;
const emit = (value) => (fk) => (state) =>
  fk({ ...state, values: [...state.values, value] });

const begin = (m) => m(emit)(identity)(empty);
const next = (reads, token) =>
  reads.reduceRight((fk, resume) => resume(token)(fk), identity)(empty);

const run = (m, input) => {
  const history = [begin(m)];
  for (const token of input) history.push(next(history.at(-1).reads, token));
  return history.map(({ values, reads }) => [values, reads.length]);
};

const array = (list) => (list === null ? [] : [list.head, ...array(list.tail)]);
const runEngine = (parser, input) => {
  const history = [engine.begin(parser)];
  for (const token of input)
    history.push(engine.next(history.at(-1).continuations, token));
  return history.map(({ result, continuations }) => [
    result.success ? array(result.values) : [],
    array(continuations).length
  ]);
};

const ours = {
  unit: engine.pure,
  bind: engine.bind,
  zero: engine.fail(null),
  plus: engine.alt,
  read: engine.read
};
const theirs = { unit, bind, zero: mzero, plus: mplus, read };

// Random parsers without `fix`, built twice from the same shape.
let seed = 1;
const random = (n) => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
  return (seed >>> 16) % n;
};
const shape = (depth) => {
  const kind = depth === 0 ? random(3) : random(6);
  if (kind === 0) return ["unit", String(random(3))];
  if (kind === 1) return random(3) === 0 ? ["zero"] : ["token", "a"];
  if (kind === 2) return ["token", "ab"[random(2)]];
  return [kind < 5 ? "bind" : "plus", shape(depth - 1), shape(depth - 1)];
};
const build = (api, [kind, x, y]) => {
  if (kind === "unit") return api.unit(x);
  if (kind === "zero") return api.zero;
  if (kind === "token")
    return api.read((t) => (t === x ? api.unit(t) : api.zero));
  if (kind === "plus") return api.plus(build(api, x), build(api, y));
  return api.bind(build(api, x), (a) =>
    api.bind(build(api, y), (b) => api.unit(a + b))
  );
};

let different = 0;
let found = 0;
const parsers = 20_000;
for (let i = 0; i < parsers; i += 1) {
  const tree = shape(5);
  const input = Array.from({ length: 5 }, () => "ab"[random(2)]);
  const a = run(build(theirs, tree), input);
  const b = runEngine(build(ours, tree), input);
  // The engine prepends to its lists, so compare values without their order.
  const sorted = (h) => JSON.stringify(h.map(([v, n]) => [[...v].sort(), n]));
  found += a.reduce((sum, [values]) => sum + values.length, 0);
  if (sorted(a) !== sorted(b)) different += 1;
}
console.log({ parsers, found, different });
