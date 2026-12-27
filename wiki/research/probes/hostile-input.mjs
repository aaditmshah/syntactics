// Threads after n opening parentheses in X -> Y | Y + X, Y -> a | ( X ).
const V1 = "./engine-v1.0.1.mjs",
  V2 = "../../../src/parsers.js";
for (const v of [V1, V2]) {
  const { map, alt, fail, read, fix, begin, next, pure } = await import(v);
  const ch = (c) => read((r) => (r === c ? pure(r) : fail(c)));
  const { x } = fix({
    x: ({ x, y }) =>
      alt(
        y,
        map((a, b, c) => a + b + c, y, ch("+"), x)
      ),
    y: ({ x }) =>
      alt(
        ch("a"),
        map((a, b, c) => a + b + c, ch("("), x, ch(")"))
      )
  });
  const len = (l) => {
    let n = 0;
    for (; l; l = l.tail) n++;
    return n;
  };
  let s = begin(x);
  const t = performance.now();
  const o = [];
  for (let i = 1; i <= 14; i++) {
    s = next(s.continuations, "(");
    if (i % 2 === 0) o.push(len(s.continuations));
  }
  console.log(
    v,
    "threads after 2,4..14 '(':",
    o.join(" "),
    (performance.now() - t).toFixed(1) + "ms"
  );
}
