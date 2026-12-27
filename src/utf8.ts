import type { Expected } from "./combinators";
import { satisfy } from "./combinators";
import type { Parser } from "./parsers";
import { alt, map } from "./parsers";

const byte = (
  minimum: number,
  maximum: number
): Parser<number, Expected<number>, number> =>
  satisfy(
    (value) => value >= minimum && value <= maximum,
    `a byte from 0x${minimum.toString(16)} to 0x${maximum.toString(16)}`
  );

const tail = byte(0x80, 0xbf);

const decode = (lead: number, ...tails: number[]) => {
  let codePoint = lead;
  for (const value of tails) codePoint = codePoint * 64 + (value - 0x80);
  return String.fromCodePoint(codePoint);
};

const two = (lead: number, a: number) => decode(lead - 0xc0, a);

const three = (lead: number, a: number, b: number) => decode(lead - 0xe0, a, b);

const four = (lead: number, a: number, b: number, c: number) =>
  decode(lead - 0xf0, a, b, c);

/**
 * Parses the UTF-8 bytes of one character. This is the grammar from RFC 3629. It
 * rejects overlong sequences, surrogates, and everything above U+10FFFF.
 */
const utf8Character: Parser<number, Expected<number>, string> = alt(
  map(decode, byte(0x00, 0x7f)),
  map(two, byte(0xc2, 0xdf), tail),
  map(three, byte(0xe0, 0xe0), byte(0xa0, 0xbf), tail),
  map(three, byte(0xe1, 0xec), tail, tail),
  map(three, byte(0xed, 0xed), byte(0x80, 0x9f), tail),
  map(three, byte(0xee, 0xef), tail, tail),
  map(four, byte(0xf0, 0xf0), byte(0x90, 0xbf), tail, tail),
  map(four, byte(0xf1, 0xf3), tail, tail, tail),
  map(four, byte(0xf4, 0xf4), byte(0x80, 0x8f), tail, tail)
);

export { utf8Character };
