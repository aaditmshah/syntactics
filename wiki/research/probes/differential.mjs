// Differential test: random non-cyclic grammars on the v1.0.1 engine and on the
// current one. Usage: node --max-old-space-size=900 differential.mjs [seed]
// Runs for about 11 seconds. Run one at a time, because it's memory hungry.
import { readFileSync } from "node:fs";
// Both engines get an iteration budget, so that divergence can be observed.
const load = (path) =>
  import(
    "data:text/javascript;base64," +
      Buffer.from(
        readFileSync(new URL(path, import.meta.url), "utf8").replace(
          'while (closure.case !== "identity") {',
          '$& if (++globalThis.__n > 60000) throw new RangeError("budget");'
        )
      ).toString("base64")
  );
const O = await load("./engine-v1.0.1.mjs");
const N = await load("../../../src/parsers.js");
// `Math.imul` matters: a normal product loses its low bits, and then the
// generator repeats itself after a few hundred grammars.
const distinct = new Set();
let seed = +(process.argv[2] ?? 1);
const rnd = (n) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
// random grammar; reject cyclic ones by computing nullable + unit-reachability
const gen = () => {
  const k = 1 + rnd(4);
  const g = [];
  for (let i = 0; i < k; i++) {
    const alts = [];
    for (let a = 0, m = 1 + rnd(3); a < m; a++) {
      const seq = [];
      for (let j = 0, l = rnd(4); j < l; j++)
        seq.push(rnd(2) ? ["a", "b"][rnd(2)] : rnd(k));
      alts.push(seq);
    }
    g.push(alts);
  }
  return g;
};
const cyclic = (g) => {
  const nul = g.map(() => false);
  for (let ch = true; ch; ) {
    ch = false;
    g.forEach((as, i) => {
      if (
        !nul[i] &&
        as.some((s) => s.every((x) => typeof x === "number" && nul[x]))
      ) {
        nul[i] = true;
        ch = true;
      }
    });
  }
  const n = g.length,
    r = g.map((as) => {
      const v = Array(n).fill(false);
      for (const s of as)
        s.forEach((x, i) => {
          if (
            typeof x === "number" &&
            s.every((y, j) => j === i || (typeof y === "number" && nul[y]))
          )
            v[x] = true;
        });
      return v;
    });
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) if (r[i][k] && r[k][j]) r[i][j] = true;
  return r.some((v, i) => v[i]);
};
const build = (L, g) => {
  const ch = (c) => L.read((r) => (r === c ? L.pure(r) : L.fail(c)));
  const o = {};
  g.forEach((as, i) => {
    o["n" + i] = (p) =>
      L.alt(
        ...as.map((s, ai) =>
          L.map(
            (...xs) => `${i}.${ai}(${xs.join(",")})`,
            ...s.map((x) => (typeof x === "number" ? p["n" + x] : ch(x)))
          )
        )
      );
  });
  return L.fix(o).n0;
};
const vals = (r) => {
  const o = [];
  if (r.success) for (let l = r.values; l; l = l.tail) o.push(l.head);
  return o;
};
const errs = (r) => {
  const o = new Set();
  if (!r.success) for (let l = r.errors; l; l = l.tail) o.add(l.head);
  return [...o].sort().join();
};
const run = (f) => {
  globalThis.__n = 0;
  try {
    return f();
  } catch (e) {
    if (e.message === "budget") return null;
    throw e;
  }
};
let oldDiv = 0,
  newDiv = 0,
  firstOld = null;
let grams = 0,
  skip = 0,
  cmp = 0,
  acc = 0,
  amb = 0,
  order = 0,
  bad = 0;
const t0 = Date.now();
while (Date.now() - t0 < 11000 && grams < 60000) {
  const g = gen();
  if (cyclic(g)) {
    skip++;
    continue;
  }
  grams++;
  distinct.add(JSON.stringify(g));
  for (let q = 0; q < 4; q++) {
    let so = run(() => O.begin(build(O, g))),
      sn = run(() => N.begin(build(N, g)));
    let inp = "";
    for (let i = 0; i <= 6; i++) {
      if (so === null || sn === null) {
        if (so === null && sn !== null) {
          oldDiv++;
          firstOld ??= JSON.stringify(g) + " after " + JSON.stringify(inp);
        }
        if (sn === null) {
          newDiv++;
        }
        break;
      }
      const a = vals(so.result),
        b = vals(sn.result);
      cmp++;
      if (a.length) acc++;
      if (a.length > 1) amb++;
      if (
        [...a].sort().join("|") !== [...b].sort().join("|") ||
        (so.continuations === null) !== (sn.continuations === null) ||
        errs(so.result) !== errs(sn.result)
      ) {
        if (bad++ < 3)
          console.log(
            "MISMATCH",
            JSON.stringify(g),
            inp,
            a,
            b,
            errs(so.result),
            errs(sn.result)
          );
        break;
      }
      if (a.join("|") !== b.join("|")) order++;
      if (so.continuations === null) break;
      const c = "ab"[rnd(2)];
      inp += c;
      {
        const x = so.continuations,
          y = sn.continuations;
        so = run(() => O.next(x, c));
        sn = run(() => N.next(y, c));
      }
    }
  }
}
console.log({
  seed: process.argv[2] ?? 1,
  distinct_grammars: distinct.size,
  grams,
  skipped_cyclic: skip,
  states: cmp,
  accepting: acc,
  ambiguous: amb,
  order_differs: order,
  mismatches: bad,
  only_old_over_budget: oldDiv,
  new_over_budget: newDiv,
  firstOld
});
