import type { Expected } from "./combinators";
import { many, text } from "./combinators";
import { parse } from "./driver";
import type { Forest } from "./parsers";
import { alt, begin, fix, map, next, pack, pure, read } from "./parsers";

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

  it("should not split a forest when an arrow resumes the same state", () => {
    expect.assertions(1);
    const resume = (token: string) => {
      if (continuations === null) throw new Error("nothing to resume");
      return next(continuations, token);
    };
    let calls = 0;
    const reader = (value: number) =>
      read<string, string, number>((token) => {
        calls += 1;
        // The inner step happens between the two values of the outer step.
        if (calls === 2) resume(token);
        return pure(value);
      });
    const { continuations } = begin(pack(alt(reader(1), reader(2))));
    expect(resume("x").result).toStrictEqual({
      success: true,
      values: { head: { alternatives: [2, 1] }, tail: null }
    });
  });
});
