// Resumes a parse state after an arrow has thrown an exception.
const V1 = "./engine-v1.0.1.mjs",
  V2 = "../../../src/parsers.js";
for (const v of [V1, V2]) {
  const L = await import(v);
  const { pure, map, alt, fail, read, fix, begin, next } = L;
  const char = (c) => read((r) => (r === c ? pure(r) : fail(c)));
  let boom = false;
  const { s } = fix({
    s: ({ s, t }) =>
      alt(
        map((_, x) => `(${x})`, char("("), t),
        char("a")
      ),
    t: ({ s }) =>
      alt(
        s,
        map(() => {
          if (boom) throw Error("boom");
          return "e";
        }, pure(0))
      )
  });
  const k = next(begin(s).continuations, "(").continuations;
  boom = true;
  try {
    next(k, "(");
  } catch (e) {
    console.log(v, "threw");
  }
  boom = false;
  const r = next(k, "(");
  console.log(
    "after exception:",
    JSON.stringify(r.result),
    "live continuations:",
    r.continuations !== null
  );
}
