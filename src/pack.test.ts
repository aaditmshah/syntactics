import type { Expected } from "./combinators";
import { many, text } from "./combinators";
import { parse } from "./driver";
import type { Forest } from "./parsers";
import { alt, fix, map, pack } from "./parsers";

type Tree = "a" | { left: Forest<Tree>; right: Forest<Tree> };

const { trees } = fix<string, Expected<string>, { trees: Forest<Tree> }>({
  trees: ({ trees }) =>
    pack(
      alt<string, Expected<string>, Tree>(
        text("a"),
        map((left, right) => ({ left, right }), trees, trees)
      )
    )
});

const countTrees = (root: Forest<Tree>) => {
  const counts = new Map<Forest<Tree>, bigint>();
  const count = (forest: Forest<Tree>): bigint => {
    let total = counts.get(forest);
    if (total === undefined) {
      total = 0n;
      for (const tree of forest.alternatives)
        total += tree === "a" ? 1n : count(tree.left) * count(tree.right);
      counts.set(forest, total);
    }
    return total;
  };
  return count(root);
};

describe("pack", () => {
  it.each([
    [1, 1n],
    [2, 1n],
    [5, 14n],
    [11, 16_796n],
    // This many results could never be listed one by one.
    [40, 680_425_371_729_975_800_390n]
  ])("should find every tree of %d leaves", (leaves, expected) => {
    expect.assertions(2);
    const outcome = parse(trees, "a".repeat(leaves));
    // eslint-disable-next-line jest/no-conditional-in-test -- narrows the type
    const values = outcome.success ? outcome.values : [];
    expect(values).toHaveLength(1);
    expect(values.map((forest) => countTrees(forest))).toStrictEqual([
      expected
    ]);
  });

  it("should parse cyclic grammars", () => {
    expect.assertions(1);
    type Cycle = Forest<Cycle | string>;
    const { cycle } = fix<string, Expected<string>, { cycle: Cycle }>({
      cycle: ({ cycle }) =>
        pack(alt<string, Expected<string>, Cycle | string>(cycle, text("a")))
    });
    const forest: Cycle = { alternatives: ["a"] };
    forest.alternatives.push(forest);
    expect(parse(cycle, "a")).toStrictEqual({
      success: true,
      values: [forest]
    });
  });

  it("should start a new forest at every position", () => {
    expect.assertions(1);
    expect(parse(pack(many(text("a"))), "aa")).toStrictEqual({
      success: true,
      values: [{ alternatives: [["a", "a"]] }]
    });
  });
});
