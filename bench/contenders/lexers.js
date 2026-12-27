// The moo lexers shared by every tokenised contender except Chevrotain, which
// has its own lexer. Decoding of strings and numbers happens in the lexer.
import moo from "moo";

const stringRegex =
  /"(?:[^"\\\u0000-\u001F]|\\(?:["\\/bfnrt]|u[0-9A-Fa-f]{4}))*"/;
const numberRegex = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[Ee][-+]?[0-9]+)?/;
const keywords = { true: true, false: false, null: null };

const punctuation = (chars) =>
  Object.fromEntries([...chars].map((char) => [char, char]));

const jsonRules = {
  space: { match: /[ \n\r\t]+/, lineBreaks: true },
  s: { match: stringRegex, value: JSON.parse },
  n: { match: numberRegex, value: Number },
  k: { match: Object.keys(keywords), value: (word) => keywords[word] },
  ...punctuation("[]{},:")
};

const arithmeticRules = {
  n: { match: /[0-9]+/, value: Number },
  ...punctuation("+-*/()")
};

const isSpace = (token) => token.type === "space";

// Nearley and syntactics never see white space.
const compile = (rules) => {
  const lexer = moo.compile(rules);
  const next = lexer.next.bind(lexer);
  lexer.next = () => {
    let token = next();
    while (token !== undefined && isSpace(token)) token = next();
    return token;
  };
  return lexer;
};

const lex = (lexer) => (input) => {
  lexer.reset(input);
  const tokens = [];
  for (let token = lexer.next(); token !== undefined; token = lexer.next())
    tokens.push(token);
  return tokens;
};

export { stringRegex, numberRegex, jsonRules, arithmeticRules, compile, lex };
