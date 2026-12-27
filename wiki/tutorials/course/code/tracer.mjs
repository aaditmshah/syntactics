// Watches the loop of a real engine from the inside. It loads the source of the
// engine and adds one line at the top of the loop, so nothing else differs.
import { readFile } from "node:fs/promises";

const paths = {
  9: "../../../research/probes/engine-v1.0.1.mjs",
  10: "../../../../src/parsers.js"
};

// Returns the engine, and `turns`, to which every turn of the loop adds a case.
export const load = async (chapter) => {
  const source = await readFile(new URL(paths[chapter], import.meta.url));
  const loop = `switch (closure.case) {`;
  const [before, after, ...others] = String(source).split(loop);
  if (after === undefined || others.length > 0)
    throw new Error("The loop of the engine has changed.");
  const observed = `${before}globalThis.turn(closure);\n${loop}${after}`;
  const engine = await import(
    `data:text/javascript,${encodeURIComponent(observed)}#${chapter}`
  );
  const turns = [];
  globalThis.turn = (closure) => turns.push(closure.case);
  return { ...engine, turns };
};
