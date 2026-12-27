import moo from "moo";
import nearley from "nearley";
import compile from "nearley/lib/compile.js";
import generate from "nearley/lib/generate.js";
import bootstrapped from "nearley/lib/nearley-language-bootstrapped.js";

import * as lexers from "./lexers.js";

const load = (source, lexer, ambiguous = false) => {
  const parser = new nearley.Parser(bootstrapped);
  parser.feed(source);
  const code = generate(compile(parser.results[0], {}), "grammar");
  const module = { exports: {} };
  // eslint-disable-next-line no-new-func -- this is how nearley works
  new Function("module", "moo", "lexer", code)(module, moo, lexer);
  const grammar = nearley.Grammar.fromCompiled(module.exports);
  return (input) => {
    const { results } = new nearley.Parser(grammar).feed(input);
    if (results.length === 0 || (results.length > 1 && !ambiguous))
      throw new Error(`${results.length} results`);
    return results[0];
  };
};

const arithmeticRules = `
E -> T {% id %}
   | E "+" T {% ([a, , b]) => a + b %}
   | E "-" T {% ([a, , b]) => a - b %}
T -> F {% id %}
   | T "*" F {% ([a, , b]) => a * b %}
   | T "/" F {% ([a, , b]) => a / b %}
F -> number {% id %}
   | "(" E ")" {% (d) => d[1] %}
`;

const jsonRules = (space) => `
value -> object {% id %} | array {% id %} | string {% id %}
       | number {% id %} | keyword {% id %}
element -> ${space} value ${space} {% (d) => d[${space ? 1 : 0}] %}
array -> "[" ${space} "]" {% () => [] %}
       | "[" elements "]" {% (d) => d[1] %}
elements -> element {% (d) => [d[0]] %}
          | elements "," element {% ([xs, , x]) => [...xs, x] %}
object -> "{" ${space} "}" {% () => ({}) %}
        | "{" members "}" {% (d) => d[1] %}
members -> member {% id %}
         | members "," member {% ([a, , b]) => ({ ...a, ...b }) %}
member -> ${space} string ${space} ":" element
  {% (d) => ({ [d[${space ? 1 : 0}]]: d[${space ? 4 : 2}] }) %}
`;

// Scannerless: every token is one character, exactly as in src/json.ts.
const jsonCharacters = `
main -> element {% id %}
${jsonRules("_")}
_ -> null | _ [ \\n\\r\\t] {% () => null %}
keyword -> "true" {% () => true %} | "false" {% () => false %}
         | "null" {% () => null %}
string -> "\\"" characters "\\"" {% (d) => d[1] %}
characters -> null {% () => "" %} | characters character {% (d) => d[0] + d[1] %}
character -> [^"\\\\\\x00-\\x1F] {% id %}
           | "\\\\" escape {% (d) => JSON.parse('"\\\\' + d[1] + '"') %}
escape -> ["\\\\/bfnrt] {% id %}
        | "u" hex hex hex hex {% (d) => d.join("") %}
hex -> [0-9A-Fa-f] {% id %}
number -> integer fraction exponent {% (d) => Number(d.join("")) %}
integer -> natural {% id %} | "-" natural {% (d) => d.join("") %}
natural -> "0" {% id %} | [1-9] {% id %}
         | [1-9] digits {% (d) => d.join("") %}
digits -> [0-9] {% id %} | digits [0-9] {% (d) => d[0] + d[1] %}
fraction -> null {% () => "" %} | "." digits {% (d) => d.join("") %}
exponent -> null {% () => "" %} | [Ee] sign digits {% (d) => d.join("") %}
sign -> null {% () => "" %} | [-+] {% id %}
`;

const jsonTokens = `
@lexer lexer
main -> element {% id %}
${jsonRules("")}
string -> %s {% (d) => d[0].value %}
number -> %n {% (d) => d[0].value %}
keyword -> %k {% (d) => d[0].value %}
`;

const arithmeticCharacters = `
main -> E {% id %}
${arithmeticRules}
number -> digits {% (d) => Number(d[0]) %}
digits -> [0-9] {% id %} | digits [0-9] {% (d) => d[0] + d[1] %}
`;

const arithmeticTokens = `
@lexer lexer
main -> E {% id %}
${arithmeticRules}
number -> %n {% (d) => d[0].value %}
`;

const scannerless = {
  json: load(jsonCharacters),
  arithmetic: load(arithmeticCharacters)
};

const tokenised = {
  json: load(jsonTokens, lexers.compile(lexers.jsonRules)),
  arithmetic: load(arithmeticTokens, lexers.compile(lexers.arithmeticRules))
};

export { load, scannerless, tokenised };
