import type { Attributes, XMLElement, XMLNode } from "./xml";
import { parseXML } from "./xml";

const element = (
  name: string,
  attributes: Attributes = {},
  ...children: XMLNode[]
): XMLElement => ({ type: "element", name, attributes, children });

const text = (value: string): XMLNode => ({ type: "text", value });

const accept = (root: XMLElement) => ({ success: true, values: [root] });

describe("xml", () => {
  it("should parse a document", () => {
    expect.assertions(1);
    const input = `<!-- An order -->
<order id="42" note='5 &gt; 4 &amp; "ok"'>
  <item   sku = "a-1"/><item sku="b-2" >Tea &#38; <b>caf&#xe9;</b></item >
  <!-- - almost done - -->
</order>
<!-- The end -->
`;
    expect(parseXML(input)).toStrictEqual(
      accept(
        element(
          "order",
          { id: "42", note: '5 > 4 & "ok"' },
          text("\n  "),
          element("item", { sku: "a-1" }),
          element(
            "item",
            { sku: "b-2" },
            text("Tea & "),
            element("b", {}, text("café"))
          ),
          text("\n  "),
          { type: "comment", value: " - almost done - " },
          text("\n")
        )
      )
    );
  });

  it("should match the names of nested tags", () => {
    expect.assertions(4);
    expect(parseXML("<a><b><a></a></b></a>")).toStrictEqual(
      accept(element("a", {}, element("b", {}, element("a"))))
    );
    expect(parseXML("<a><b></a></b>")).toStrictEqual({
      success: false,
      reason: "rejected",
      index: 8,
      errors: [{ expected: '"</b"', received: "a" }],
      expected: []
    });
    expect(parseXML("<ab></a>")).toMatchObject({
      reason: "rejected",
      index: 7
    });
    expect(parseXML("<a></ab>")).toMatchObject({
      reason: "rejected",
      index: 6
    });
  });

  it("should parse deeply nested elements", () => {
    expect.assertions(1);
    const depth = 1000;
    expect(parseXML("<a>".repeat(depth) + "</a>".repeat(depth))).toMatchObject({
      success: true
    });
  });

  it("should decode references", () => {
    expect.assertions(1);
    expect(
      parseXML(
        "<a>&lt;&gt;&amp;&apos;&quot;&#9;&#10;&#13;&#xE000;&#x1F409;</a>"
      )
    ).toStrictEqual(
      accept(element("a", {}, text("<>&'\"\t\n\r\uE000\u{1F409}")))
    );
  });

  it.each([
    ["an unknown entity", "<a>&nope;</a>"],
    ["a bare ampersand", "<a>1 & 2</a>"],
    ["the null character", "<a>&#0;</a>"],
    ["a surrogate", "<a>&#xD800;</a>"],
    ["a number which is too big", "<a>&#x110000;</a>"],
    ["two hyphens in a comment", "<a><!-- a -- b --></a>"],
    ["three hyphens before the end of a comment", "<a><!-- a ---></a>"],
    ["an unquoted attribute", "<a b=c/>"],
    ["attributes without a space", "<a b='1'c='2'/>"],
    ["< in an attribute", "<a b='<'/>"],
    ["a name starting with a digit", "<1/>"]
  ])("should reject %s", (_, input) => {
    expect.assertions(1);
    expect(parseXML(input)).toMatchObject({ reason: "rejected" });
  });

  it("should reject a repeated attribute", () => {
    expect.assertions(2);
    // The other errors say what else could have come instead of the last quote.
    const outcome = parseXML("<a b='1' c='2' b='3'/>");
    expect(outcome).toMatchObject({ reason: "rejected", index: 19 });
    expect(outcome).toHaveProperty(
      "errors",
      expect.arrayContaining([{ expected: "a new attribute", received: "b" }])
    );
  });

  it("should need exactly one root element", () => {
    expect.assertions(4);
    expect(parseXML("")).toMatchObject({ reason: "incomplete" });
    expect(parseXML("<a><b>")).toMatchObject({ reason: "incomplete" });
    expect(parseXML("<a><b>")).toHaveProperty(
      "expected",
      expect.arrayContaining(['"</b"'])
    );
    expect(parseXML("<a/><b/>")).toMatchObject({ reason: "rejected" });
  });
});
