// Loads one contender, so that each one can have a process to itself.
import * as lexers from "./lexers.js";
import { engines, loadSyntactics, toURL } from "./syntactics.js";

const withLexer = ({ jsonTokens, arithmeticTokens }) => {
  const lexJSON = lexers.lex(lexers.compile(lexers.jsonRules));
  const lexArithmetic = lexers.lex(lexers.compile(lexers.arithmeticRules));
  return {
    json: (input) => jsonTokens(lexJSON(input)),
    arithmetic: (input) => arithmeticTokens(lexArithmetic(input))
  };
};

const library = (path) => async () => (await import(path)).default;

const contenders = {
  "syntactics": () => loadSyntactics(engines.current),
  "syntactics v1.0.1": () => loadSyntactics(engines.old),
  "syntactics + moo": async () =>
    withLexer(await loadSyntactics(engines.current)),
  "nearley": async () => (await import("./nearley.js")).scannerless,
  "nearley + moo": async () => (await import("./nearley.js")).tokenised,
  "parsimmon": library("./parsimmon.js"),
  "arcsecond": library("./arcsecond.js"),
  "ohm": library("./ohm.js"),
  "peggy": library("./peggy.js"),
  "chevrotain": library("./chevrotain.js"),
  "floor": library("./handwritten.js")
};

// Any other name is the path of an engine, e.g. of an experiment.
const load = (name) =>
  Object.hasOwn(contenders, name)
    ? contenders[name]()
    : loadSyntactics(toURL(name));

export { load };
export const names = Object.keys(contenders);
