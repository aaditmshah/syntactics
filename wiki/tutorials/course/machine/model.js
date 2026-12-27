// The part of the machine page that isn't about drawing. It's a classic script,
// so that the page works when you open the file, without a server. It uses the
// functions of engine.js, which is a copy of src/parsers.js.

const LIMIT = 5000;

const itemsOf = (list) => {
  const items = [];
  for (let rest = list; rest !== null; rest = rest.tail) items.push(rest.head);
  return items;
};

// "list → 1 | list , 1" on every line. A name on the left is a nonterminal.
// Everything else is a token, and has to be one character. An empty rule is ε.
const readGrammar = (text) => {
  const rules = new Map();
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const [, name, body] = /^\s*(\S+)\s*(?:→|->)(.*)$/u.exec(line) ?? [];
    if (name === undefined) throw new Error(`No arrow in “${line.trim()}”.`);
    if (rules.has(name)) throw new Error(`“${name}” is defined twice.`);
    const bodies = body.split("|").map((rule) => rule.trim().split(/\s+/u));
    rules.set(
      name,
      bodies.map((body) => body.filter((s) => s !== "" && s !== "ε"))
    );
  }
  if (rules.size === 0) throw new Error("Write at least one rule.");
  for (const symbol of [...rules.values()].flat(2))
    if (!rules.has(symbol) && [...symbol].length !== 1)
      throw new Error(`“${symbol}” has no rule, and isn't one character.`);
  return rules;
};

// Runs the real engine, and writes down what happens at every position:
// - found: the rules that were completed, and where they had started
// - desks: the nonterminals that were entered, with the cards on their sheets
// - reads: the rules that wait for the next token
// - alive: the cards that can still receive a value after this step
const observe = (rules, input) => {
  const [start] = rules.keys();
  let position = 0;
  let completed = 0;
  let found = new Map();
  let entered = [];

  const complete = (name, body, parts) => {
    completed += 1;
    if (completed > LIMIT)
      throw new Error(
        `More than ${LIMIT} rules were completed. Does a rule lead back to itself without a token?`
      );
    const from = parts.length === 0 ? position : parts[0].from;
    const rule = `${name} → ${body.join(" ") || "ε"}`;
    const key = `${rule} ${from}`;
    const known = found.get(key);
    if (known === undefined) found.set(key, { name, rule, from, times: 1 });
    else known.times += 1;
    return { from };
  };

  const token = (expected) =>
    read((received) =>
      received === expected ? pure({ from: position - 1 }) : fail(expected)
    );

  const rule = (name, body, parsers) => {
    const iterate = (index, parts) => {
      if (index === body.length) return pure(complete(name, body, parts));
      const arrow = (part) => iterate(index + 1, [...parts, part]);
      arrow.item = { name, body, dot: index };
      return bind(parsers[body[index]] ?? token(body[index]), arrow);
    };
    // An empty rule must wait until it's run, like the others.
    return body.length === 0
      ? bind(pure(null), () => iterate(0, []))
      : iterate(0, []);
  };

  const parsers = fix(
    Object.fromEntries(
      [...rules].map(([name, bodies]) => [
        name,
        (parsers) => {
          entered.push(name);
          return alt(...bodies.map((body) => rule(name, body, parsers)));
        }
      ])
    )
  );

  const ids = new Map();
  const idOf = (record) => {
    if (!ids.has(record)) ids.set(record, ids.size);
    return ids.get(record);
  };

  // Follows the cards from the waiting reads. Only what can be reached is alive.
  const inspect = ({ continuations }) => {
    const alive = new Set();
    const fresh = new Map();
    const records = itemsOf(continuations).map((record) => record.continuation);
    const reads = records.map((record) => record.arrow.item);
    const seen = new Set();
    for (const record of records) {
      if (seen.has(record)) continue;
      seen.add(record);
      if (record.case === "compose") records.push(record.continuation);
      if (record.case !== "reduce") continue;
      const isNew = !ids.has(record);
      alive.add(idOf(record));
      const consumers = itemsOf(record.continuations).reverse();
      records.push(...consumers);
      if (!isNew) continue;
      const cards = consumers.map((card) => card.arrow?.item ?? null);
      const [first] = cards.filter((card) => card !== null);
      const name = first === undefined ? start : first.body[first.dot];
      fresh.set(name, { id: idOf(record), name, cards });
    }
    const desks = entered.map(
      (name) => fresh.get(name) ?? { id: null, name, cards: [] }
    );
    return { alive, desks, reads };
  };

  const columns = [];
  const record = (token, state) => {
    columns.push({
      token,
      found: [...found.values()],
      results: state.result.success ? itemsOf(state.result.values).length : 0,
      ...inspect(state)
    });
    found = new Map();
    entered = [];
    return state;
  };

  let state = record(null, begin(parsers[start]));
  for (const character of input) {
    if (state.continuations === null) break;
    position += 1;
    state = record(character, next(state.continuations, character));
  }
  return columns;
};
