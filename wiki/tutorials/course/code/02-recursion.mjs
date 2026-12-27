// Chapter 2. Recursive grammars. Laziness makes right recursion work. Left
// recursion still never returns, because it calls itself before reading.
import { alt, char, map } from "./01-list-of-successes.mjs";

export * from "./01-list-of-successes.mjs";

export const fix = (combinators) => {
  const parsers = {};
  for (const key of Object.keys(combinators))
    parsers[key] = (input) => combinators[key](parsers)(input);
  return parsers;
};

const pair = (first, _comma, second) => `(${first},${second})`;

export const { right } = fix({
  right: ({ right }) => alt(char("1"), map(pair, char("1"), char(","), right))
});

export const { left } = fix({
  left: ({ left }) => alt(char("1"), map(pair, left, char(","), char("1")))
});
