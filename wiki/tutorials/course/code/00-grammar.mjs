// Chapter 0. Plays with a grammar as you would on paper: start with one symbol,
// keep replacing the leftmost nonterminal, and collect what has none left.
//   grammar = { S: [["(", "S", ")"], []] }, where the keys are the nonterminals

// Every sentence with at most `limit` tokens. Longer drafts are thrown away, so
// a grammar with many rules that match nothing could lose a sentence.
export const sentences = (grammar, start, limit) => {
  const found = new Set();
  const seen = new Set();
  const drafts = [[start]];
  for (const draft of drafts) {
    const key = draft.join(" ");
    const tokens = draft.filter((symbol) => !(symbol in grammar)).length;
    if (seen.has(key) || tokens > limit || draft.length > 2 * limit + 2)
      continue;
    seen.add(key);
    const index = draft.findIndex((symbol) => symbol in grammar);
    if (index === -1) found.add(draft.join(""));
    else
      for (const body of grammar[draft[index]])
        drafts.push([
          ...draft.slice(0, index),
          ...body,
          ...draft.slice(index + 1)
        ]);
  }
  return [...found].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
};

// Replays a derivation. `choices` says which rule to use at every step.
export const derive = (grammar, start, choices) => {
  let draft = [start];
  const lines = [draft.join(" ")];
  for (const choice of choices) {
    const index = draft.findIndex((symbol) => symbol in grammar);
    draft = [
      ...draft.slice(0, index),
      ...grammar[draft[index]][choice],
      ...draft.slice(index + 1)
    ];
    lines.push(draft.join(" ") || "(nothing)");
  }
  return lines;
};
