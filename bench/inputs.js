// Deterministic inputs: the same size always gives the same text.
const random = (seed) => {
  let state = seed;
  return (n) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >> 8) % n;
  };
};

const words = ["parser", "état", "left recursion", 'a "quoted" word', "tab\t"];

// An array of records, pretty printed. It grows in width and not in depth.
const json = (size) => {
  const next = random(1);
  const records = [];
  let length = 0;
  while (length < size) {
    const record = {
      id: records.length,
      name: words[next(words.length)],
      score: (next(2_000_000) - 1_000_000) / 1000,
      ratio: next(100) * 1e-9,
      active: next(2) === 0,
      parent: next(3) === 0 ? null : next(1000),
      tags: Array.from({ length: next(4) }, () => words[next(words.length)]),
      position: { x: next(500), y: -next(500) }
    };
    records.push(record);
    length = JSON.stringify(records, null, 2).length;
  }
  return JSON.stringify(records, null, 2);
};

// A long sum of short products, some of them with nested parentheses.
const arithmetic = (size) => {
  const next = random(2);
  const factor = (depth) =>
    depth > 0 && next(5) === 0
      ? `(${sum(2 + next(3), depth - 1)})`
      : String(1 + next(999));
  const product = (depth) => {
    let text = factor(depth);
    for (let n = next(3); n > 0; n -= 1) text += "*/"[next(2)] + factor(depth);
    return text;
  };
  const sum = (terms, depth) => {
    let text = product(depth);
    for (let n = 1; n < terms; n += 1) text += "+-"[next(2)] + product(depth);
    return text;
  };
  let text = product(4);
  while (text.length < size) text += "+-"[next(2)] + product(4);
  return text;
};

const remember = (make) => {
  const cache = new Map();
  return (size) => {
    if (!cache.has(size)) cache.set(size, make(size));
    return cache.get(size);
  };
};

const cachedJSON = remember(json);
const cachedArithmetic = remember(arithmetic);

export { cachedJSON as json, cachedArithmetic as arithmetic };
