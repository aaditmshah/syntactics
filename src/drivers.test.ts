import fc from "fast-check";
import { many, separatedBy, between, text, matching } from "./combinators";
import { parse } from "./driver";
import { map, fail } from "./parsers";
import { parseTolerantly } from "./recovery";
import { createSession } from "./session";
import { utf8Character } from "./utf8";

const digit = matching(/\d/u, "digit");

const list = between(text("["), separatedBy(digit, text(",")), text("]"));

const isValid = (bytes: Uint8Array) => {
  try {
    new TextDecoder("utf8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
};

describe("parseTolerantly", () => {
  it("should skip the tokens which can't be parsed", () => {
    expect.assertions(1);
    const { outcome, skipped } = parseTolerantly(list, "[1,,2x]]");
    expect({
      outcome,
      skipped: skipped.map(({ index, reason }) => [index, reason])
    }).toStrictEqual({
      outcome: { success: true, values: [["1", "2"]] },
      skipped: [
        [3, "rejected"],
        [5, "rejected"],
        [7, "trailing"]
      ]
    });
  });

  it("should stop after skipping too many tokens", () => {
    expect.assertions(1);
    expect(parseTolerantly(list, "[1xyz]", 1)).toMatchObject({
      outcome: { success: false, reason: "rejected", index: 3 },
      skipped: [{ index: 2 }]
    });
  });

  it("should not accept a parser which always fails", () => {
    expect.assertions(1);
    expect(parseTolerantly(fail("never"), "ab")).toMatchObject({
      outcome: { success: false, reason: "rejected", errors: ["never"] }
    });
  });
});

describe("createSession", () => {
  it("should agree with parsing from scratch after every edit", () => {
    expect.hasAssertions();
    const edits = fc.array(
      fc.record({
        start: fc.integer({ min: -1, max: 14 }),
        deleteCount: fc.integer({ min: -2, max: 5 }),
        inserted: fc.constantFrom("", "[", "]", "1,", ",2", "3", "[1,2,3]")
      })
    );
    fc.assert(
      fc.property(edits, fc.integer({ min: 1, max: 4 }), (steps, interval) => {
        const session = createSession(list, interval);
        const tokens: string[] = [];
        for (const { start, deleteCount, inserted } of steps) {
          tokens.splice(Math.max(start, 0), deleteCount, ...inserted);
          expect(session.edit(start, deleteCount, inserted)).toStrictEqual(
            parse(list, tokens)
          );
        }
      })
    );
  });

  it("should use a default interval", () => {
    expect.assertions(1);
    const session = createSession(list);
    expect(session.edit(0, 0, "[1]")).toMatchObject({ success: true });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "should reject the interval %d",
    (interval) => {
      expect.assertions(1);
      expect(() => createSession(list, interval)).toThrow(RangeError);
    }
  );
});

describe("utf8Character", () => {
  const characters = map((parts) => parts.join(""), many(utf8Character));

  it("should decode every kind of character", () => {
    expect.hasAssertions();
    fc.assert(
      fc.property(fc.fullUnicodeString(), (string) => {
        expect(parse(characters, Buffer.from(string))).toStrictEqual({
          success: true,
          values: [string]
        });
      })
    );
  });

  it("should agree with TextDecoder about which bytes are valid", () => {
    expect.hasAssertions();
    const interesting = fc.constantFrom(
      0x00,
      0x7f,
      0x80,
      0x8f,
      0x90,
      0x9f,
      0xa0,
      0xbf,
      0xc0,
      0xc1,
      0xc2,
      0xdf,
      0xe0,
      0xe1,
      0xec,
      0xed,
      0xee,
      0xef,
      0xf0,
      0xf1,
      0xf4,
      0xf5
    );
    fc.assert(
      fc.property(fc.array(interesting, { maxLength: 5 }), (values) => {
        const bytes = Uint8Array.from(values);
        expect(parse(characters, bytes).success).toBe(isValid(bytes));
      }),
      { numRuns: 5000 }
    );
  });
});
