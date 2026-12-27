// Checks the class of every context-free grammar in src/examples/grammar-classes
// with textbook constructions: canonical LR(k) item sets, and full (not strong)
// LL(k) lookahead sets. It doesn't use the library.
//
//   node --max-old-space-size=900 wiki/research/probes/classify-grammars.mjs
//
// A grammar is an object of nonterminals. The first one is the start symbol. An
// alternative is a string of symbols separated by spaces. "" is the empty string.
const grammars = {
  "LL(1): brackets": { S: ["( S ) S", ""] },
  "LL(2): assignment or call": { S: ["i = i", "i ( )"] },
  "left recursive: difference": { E: ["E - d", "d"] },
  "LR(1), not LL(k): two closers": {
    S: ["a B b", "a C c"],
    B: ["a B b", "x"],
    C: ["a C c", "x"]
  },
  "LR(2): rules without separators": {
    G: ["G R", "R"],
    R: ["i : N"],
    N: ["N i", ""]
  },
  "not LR(k): even palindromes": { S: ["a S a", "b S b", ""] },
  "ambiguous: dangling else": { S: ["if S", "if S else S", "s"] },
  "dangling else, resolved": {
    S: ["O", "C"],
    O: ["if S", "if C else O"],
    C: ["if C else C", "s"]
  },
  "hidden left recursion": { S: ["N S b", "c"], N: ["x", ""] }
};

const compile = (source) => {
  const rules = Object.entries(source).flatMap(([left, alternatives]) =>
    alternatives.map((text) => ({
      left,
      right: text === "" ? [] : text.split(" ")
    }))
  );
  const start = Object.keys(source)[0];
  return { rules, start, isNonterminal: (x) => Object.hasOwn(source, x) };
};

// A lookahead is a list of at most k terminals, joined with spaces.
const words = (text) => (text === "" ? [] : text.split(" "));

const concat = (k, xs, ys) => {
  const result = new Set();
  for (const x of xs)
    for (const y of ys)
      result.add([...words(x), ...words(y)].slice(0, k).join(" "));
  return result;
};

const makeFirst = ({ rules, isNonterminal }, k) => {
  const table = new Map(rules.map(({ left }) => [left, new Set()]));
  const first = (symbols, after) => {
    let result = new Set([""]);
    for (const symbol of symbols)
      result = concat(
        k,
        result,
        isNonterminal(symbol) ? table.get(symbol) : [symbol]
      );
    return concat(k, result, after);
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const { left, right } of rules)
      for (const word of first(right, [""]))
        if (!table.get(left).has(word)) {
          table.get(left).add(word);
          changed = true;
        }
  }
  return first;
};

const intersects = (xs, ys) => [...xs].some((x) => ys.has(x));

const isLL = (grammar, k) => {
  const { rules, start, isNonterminal } = grammar;
  const first = makeFirst(grammar, k);
  const seen = new Set();
  const queue = [[start, new Set([""])]];
  while (queue.length > 0) {
    const [left, after] = queue.pop();
    const key = `${left}|${[...after].sort().join("|")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const choices = rules.filter((rule) => rule.left === left);
    const lookaheads = choices.map(({ right }) => first(right, after));
    for (const [i, xs] of lookaheads.entries())
      for (const ys of lookaheads.slice(i + 1))
        if (intersects(xs, ys)) return false;
    for (const { right } of choices)
      for (const [i, symbol] of right.entries())
        if (isNonterminal(symbol))
          queue.push([symbol, first(right.slice(i + 1), after)]);
  }
  return true;
};

const isLR = (grammar, k) => {
  const { isNonterminal, start } = grammar;
  const rules = [{ left: "^", right: [start] }, ...grammar.rules];
  const first = makeFirst(grammar, k);

  const close = (kernel) => {
    const items = new Map();
    const queue = [...kernel];
    while (queue.length > 0) {
      const item = queue.pop();
      const key = item.join("|");
      if (items.has(key)) continue;
      items.set(key, item);
      const [rule, dot, after] = item;
      const { right } = rules[rule];
      if (!isNonterminal(right[dot])) continue;
      for (const [index, { left }] of rules.entries())
        if (left === right[dot])
          for (const word of first(right.slice(dot + 1), [after]))
            queue.push([index, 0, word]);
    }
    return items;
  };

  const hasConflict = (items) => {
    const reductions = new Map();
    for (const [rule, dot, after] of items.values())
      if (dot === rules[rule].right.length) {
        if (reductions.has(after) && reductions.get(after) !== rule)
          return true;
        reductions.set(after, rule);
      }
    for (const [rule, dot, after] of items.values()) {
      const rest = rules[rule].right.slice(dot);
      if (rest.length === 0 || isNonterminal(rest[0])) continue;
      for (const word of first(rest, [after]))
        if (reductions.has(word)) return true;
    }
    return false;
  };

  const seen = new Set();
  const queue = [close([[0, 0, ""]])];
  while (queue.length > 0) {
    const items = queue.pop();
    const key = [...items.keys()].sort().join("\n");
    if (seen.has(key)) continue;
    seen.add(key);
    if (hasConflict(items)) return false;
    const kernels = new Map();
    for (const [rule, dot, after] of items.values()) {
      const symbol = rules[rule].right[dot];
      if (symbol === undefined) continue;
      if (!kernels.has(symbol)) kernels.set(symbol, []);
      kernels.get(symbol).push([rule, dot + 1, after]);
    }
    for (const kernel of kernels.values()) queue.push(close(kernel));
  }
  return true;
};

const smallest = (check, grammar, limit) => {
  for (let k = 0; k <= limit; k += 1) if (check(grammar, k)) return `k = ${k}`;
  return `none up to ${limit}`;
};

for (const [name, source] of Object.entries(grammars)) {
  const grammar = compile(source);
  console.log(
    `${name.padEnd(34)} LL: ${smallest(isLL, grammar, 4).padEnd(
      14
    )} LR: ${smallest(isLR, grammar, 4)}`
  );
}
