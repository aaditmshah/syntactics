// Loads a syntactics engine and the JSON grammar in src/json.ts, which is run
// unchanged. The types are stripped by Node, and only the import is rewritten.
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";

const root = new URL("../../", import.meta.url);

const dataURL = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;

const drive = (engine, parser) => {
  const { begin, next } = engine;
  return (tokens) => {
    let state = begin(parser);
    for (const token of tokens) {
      if (state.continuations === null) throw new Error("syntax error");
      state = next(state.continuations, token);
    }
    const { result } = state;
    if (!result.success) throw new Error("syntax error");
    if (result.values.tail !== null) throw new Error("ambiguous");
    return result.values.head;
  };
};

const concat = (...parts) => parts.join("");

const binary = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b
};

// E -> E + T | E - T | T ; T -> T * F | T / F | F ; F -> number | ( E )
const arithmetic = ({ map, alt, fix }, terminal, number) =>
  fix({
    expression: ({ expression, term }) =>
      alt(
        term,
        map((a, f, b) => binary[f](a, b), expression, terminal("+-"), term)
      ),
    term: ({ term, factor }) =>
      alt(
        factor,
        map((a, f, b) => binary[f](a, b), term, terminal("*/"), factor)
      ),
    factor: ({ expression }) =>
      alt(
        number,
        map((_1, x, _2) => x, terminal("("), expression, terminal(")"))
      )
  }).expression;

const scannerlessArithmetic = (engine) => {
  const { pure, map, alt, fail, read, fix } = engine;
  const oneOf = (chars) =>
    read((c) => (chars.includes(c) ? pure(c) : fail(chars)));
  const digit = oneOf("0123456789");
  const { digits } = fix({
    digits: ({ digits }) => alt(digit, map(concat, digits, digit))
  });
  return arithmetic(engine, oneOf, map(Number, digits));
};

// The token type is one character for punctuation. See lexers.js.
const terminals = ({ pure, fail, read }) => ({
  punctuation: (types) =>
    read((t) => (types.includes(t.type) ? pure(t.type) : fail(types))),
  literal: (type) => read((t) => (t.type === type ? pure(t.value) : fail(type)))
});

const tokenisedArithmetic = (engine) => {
  const { punctuation, literal } = terminals(engine);
  return arithmetic(engine, punctuation, literal("n"));
};

const tokenisedJSON = (engine) => {
  const { map, alt, fix } = engine;
  const { punctuation, literal } = terminals(engine);
  return fix({
    value: ({ object, array }) =>
      alt(object, array, literal("s"), literal("n"), literal("k")),
    array: ({ elements }) =>
      alt(
        map(() => [], punctuation("["), punctuation("]")),
        map((_1, xs, _2) => xs, punctuation("["), elements, punctuation("]"))
      ),
    elements: ({ elements, value }) =>
      alt(
        map((x) => [x], value),
        map((xs, _, x) => [...xs, x], elements, punctuation(","), value)
      ),
    object: ({ members }) =>
      alt(
        map(() => ({}), punctuation("{"), punctuation("}")),
        map((_1, o, _2) => o, punctuation("{"), members, punctuation("}"))
      ),
    members: ({ members, member }) =>
      alt(
        member,
        map((a, _, b) => ({ ...a, ...b }), members, punctuation(","), member)
      ),
    member: ({ value }) =>
      map((k, _, v) => ({ [k]: v }), literal("s"), punctuation(":"), value)
  }).value;
};

// `url` can name any engine with the same interface, e.g. an experiment.
const loadSyntactics = async (url) => {
  const engine = await import(url);
  const source = stripTypeScriptTypes(
    readFileSync(new URL("src/json.ts", root), "utf8")
  );
  const rewritten = source.replace('"./parsers"', JSON.stringify(url));
  if (rewritten === source) throw new Error("src/json.ts has no engine import");
  const { parseJSON } = await import(dataURL(rewritten));
  return {
    engine,
    json: (input) => {
      const result = parseJSON(input);
      if (!result.success) throw new Error("syntax error");
      return result.values.head;
    },
    arithmetic: drive(engine, scannerlessArithmetic(engine)),
    // These two take the tokens of a moo lexer.
    jsonTokens: drive(engine, tokenisedJSON(engine)),
    arithmeticTokens: drive(engine, tokenisedArithmetic(engine))
  };
};

const engines = {
  current: new URL("src/parsers.js", root).href,
  old: new URL("wiki/research/probes/engine-v1.0.1.mjs", root).href
};

const toURL = (path) => pathToFileURL(path).href;

export { loadSyntactics, engines, toURL };
