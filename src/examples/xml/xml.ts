import type { Expected } from "../../combinators";
import {
  between,
  fold,
  matching,
  noneOf,
  oneOf,
  text
} from "../../combinators";
import { parse } from "../../driver";
import type { Parser } from "../../parsers";
import { alt, bind, fail, fix, map, pure } from "../../parsers";

// A subset of XML 1.0: elements, attributes, text, comments, and references. There
// are no declarations, processing instructions, or CDATA sections, and `]]>` isn't
// rejected in text. The names of elements aren't known in advance. Hence, no
// context-free grammar can match the opening tags with the closing tags.

type CharParser<A> = Parser<string, Expected<string>, A>;

type Attributes = Record<string, string>;

interface XMLElement {
  type: "element";
  name: string;
  attributes: Attributes;
  children: XMLNode[];
}

type XMLNode =
  | XMLElement
  | { type: "comment"; value: string }
  | { type: "text"; value: string };

/** The children of an unfinished element, the last one first. */
type Nodes = { last: XMLNode; init: Nodes } | null;

const concat = (left: string, right: string) => left + right;

const space = oneOf(" \t\r\n");

const spaces: CharParser<null> = fold(space, null, () => null);

const identifier: CharParser<string> = map(
  concat,
  matching(/[\p{L}_:]/u, "a name"),
  fold(matching(/[\p{L}\p{N}_:.-]/u, "a name"), "", concat)
);

const isCharacter = (code: number) =>
  code === 0x9 ||
  code === 0xa ||
  code === 0xd ||
  (code >= 0x20 && code <= 0xd7_ff) ||
  (code >= 0xe0_00 && code <= 0xff_fd) ||
  (code >= 0x1_00_00 && code <= 0x10_ff_ff);

const codePoint = (
  prefix: string,
  digit: CharParser<string>,
  radix: number
): CharParser<string> =>
  bind(
    between(
      text(prefix),
      map(concat, digit, fold(digit, "", concat)),
      text(";")
    ),
    (digits) => {
      const code = Number.parseInt(digits, radix);
      return isCharacter(code)
        ? pure(String.fromCodePoint(code))
        : fail({ expected: "a character", received: digits });
    }
  );

const reference: CharParser<string> = alt(
  map((_) => "<", text("&lt;")),
  map((_) => ">", text("&gt;")),
  map((_) => "&", text("&amp;")),
  map((_) => "'", text("&apos;")),
  map((_) => '"', text("&quot;")),
  codePoint("&#", matching(/\d/u, "a digit"), 10),
  codePoint("&#x", matching(/[\dA-Fa-f]/u, "a hexadecimal digit"), 16)
);

const quoted = (quote: string): CharParser<string> =>
  between(
    text(quote),
    fold(alt(noneOf(`<&${quote}`), reference), "", concat),
    text(quote)
  );

const attribute: CharParser<[string, string]> = map(
  (_1, _2, key, _3, _4, _5, value) => [key, value],
  space,
  spaces,
  identifier,
  spaces,
  text("="),
  spaces,
  alt(quoted('"'), quoted("'"))
);

/** An attribute can't appear twice, so the grammar depends on the previous ones. */
const attributesAfter = (attributes: Attributes): CharParser<Attributes> =>
  alt(
    pure(attributes),
    bind(attribute, ([key, value]) =>
      Object.hasOwn(attributes, key)
        ? fail({ expected: "a new attribute", received: key })
        : attributesAfter({ ...attributes, [key]: value })
    )
  );

const openingTag = map(
  (_1, name, attributes, _2, isEmpty) => ({ name, attributes, isEmpty }),
  text("<"),
  identifier,
  attributesAfter({}),
  spaces,
  alt(
    map((_) => false, text(">")),
    map((_) => true, text("/>"))
  )
);

const closingTag = (name: string) =>
  map((_1, _2, _3) => null, text(`</${name}`), spaces, text(">"));

// A comment can't contain `--`. Hence, every `-` needs something else after it.
const comment: CharParser<XMLNode> = map(
  (_1, value, _2) => ({ type: "comment", value }),
  text("<!--"),
  fold(alt(noneOf("-"), map(concat, text("-"), noneOf("-"))), "", concat),
  text("-->")
);

const toArray = (nodes: Nodes): XMLNode[] => {
  const array: XMLNode[] = [];
  for (let rest = nodes; rest !== null; rest = rest.init) array.push(rest.last);
  return array.reverse();
};

const append = (nodes: Nodes, next: XMLNode | string): Nodes => {
  if (typeof next !== "string") return { last: next, init: nodes };
  return nodes?.last.type === "text"
    ? {
        last: { type: "text", value: nodes.last.value + next },
        init: nodes.init
      }
    : { last: { type: "text", value: next }, init: nodes };
};

const { element } = fix<
  string,
  Expected<string>,
  { element: XMLElement; content: Nodes }
>({
  // The name in the opening tag decides which closing tag is accepted.
  element: ({ content }) =>
    bind(openingTag, ({ name, attributes, isEmpty }) => {
      const make = (nodes: Nodes): XMLElement => ({
        type: "element",
        name,
        attributes,
        children: toArray(nodes)
      });
      return isEmpty ? pure(make(null)) : map(make, content, closingTag(name));
    }),
  content: ({ element, content }) =>
    alt(
      pure(null),
      map(
        append,
        content,
        alt<string, Expected<string>, XMLNode | string>(
          noneOf("<&"),
          reference,
          comment,
          element
        )
      )
    )
});

const miscellaneous: CharParser<null> = fold(
  alt<string, Expected<string>, XMLNode | string>(space, comment),
  null,
  () => null
);

const document: CharParser<XMLElement> = between(
  miscellaneous,
  element,
  miscellaneous
);

/** Parses a document and returns its root element. */
const parseXML = (input: string) => parse(document, input);

export type { Attributes, XMLElement, XMLNode };
export { parseXML };
