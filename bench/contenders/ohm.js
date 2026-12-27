import * as ohm from "ohm-js";

const jsonGrammar = ohm.grammar(String.raw`
JSON {
  Value = Object | Array | string | number | true | false | null
  Object = "{" ListOf<Pair, ","> "}"
  Pair = string ":" Value
  Array = "[" ListOf<Value, ","> "]"
  true = "true"
  false = "false"
  null = "null"
  string = "\"" character* "\""
  character = ~("\"" | "\\" | "\u{0}".."\u{1F}") any  -- plain
            | "\\" ("\"" | "\\" | "/" | "b" | "f" | "n" | "r" | "t")  -- escape
            | "\\u" hexDigit hexDigit hexDigit hexDigit  -- unicode
  number = "-"? natural ("." digit+)? exponent?
  natural = "1".."9" digit*  -- many
          | "0"
  exponent = ("e" | "E") ("+" | "-")? digit+
  space := " " | "\n" | "\r" | "\t"
}`);

const jsonSemantics = jsonGrammar.createSemantics().addOperation("evaluate", {
  Object: (_1, pairs, _2) =>
    Object.fromEntries(pairs.asIteration().children.map((p) => p.evaluate())),
  Pair: (key, _, value) => [key.evaluate(), value.evaluate()],
  Array: (_1, values, _2) =>
    values.asIteration().children.map((v) => v.evaluate()),
  true: (_) => true,
  false: (_) => false,
  null: (_) => null,
  string(_1, _2, _3) {
    return JSON.parse(this.sourceString);
  },
  number(_1, _2, _3, _4, _5) {
    return Number(this.sourceString);
  }
});

// Ohm supports left recursion, so this is the textbook grammar.
const arithmeticGrammar = ohm.grammar(String.raw`
Arithmetic {
  expression = expression "+" term  -- add
             | expression "-" term  -- subtract
             | term
  term = term "*" factor  -- multiply
       | term "/" factor  -- divide
       | factor
  factor = digit+  -- number
         | "(" expression ")"  -- group
}`);

const arithmeticSemantics = arithmeticGrammar
  .createSemantics()
  .addOperation("evaluate", {
    expression_add: (a, _, b) => a.evaluate() + b.evaluate(),
    expression_subtract: (a, _, b) => a.evaluate() - b.evaluate(),
    term_multiply: (a, _, b) => a.evaluate() * b.evaluate(),
    term_divide: (a, _, b) => a.evaluate() / b.evaluate(),
    factor_number(_) {
      return Number(this.sourceString);
    },
    factor_group: (_1, x, _2) => x.evaluate()
  });

const run = (grammar, semantics) => (input) => {
  const match = grammar.match(input);
  if (match.failed()) throw new Error(match.message);
  return semantics(match).evaluate();
};

export default {
  json: run(jsonGrammar, jsonSemantics),
  arithmetic: run(arithmeticGrammar, arithmeticSemantics)
};
