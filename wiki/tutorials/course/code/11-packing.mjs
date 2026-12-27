// Chapter 11. A forest stands for all the ways of parsing the same tokens. The
// engine is still the library of today. These functions read what `pack` returns.
export * from "../../../../src/parsers.js";

// How many trees are in a forest? A node is { left, right }, all else is a leaf.
export const countTrees = (root) => {
  const counts = new Map();
  const count = (forest) => {
    if (!counts.has(forest))
      counts.set(
        forest,
        forest.alternatives.reduce(
          (total, tree) =>
            total +
            (tree.left === undefined
              ? 1n
              : count(tree.left) * count(tree.right)),
          0n
        )
      );
    return counts.get(forest);
  };
  return count(root);
};
