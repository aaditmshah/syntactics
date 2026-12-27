// The page in ../machine must work without a server, so it can't import the
// library. It has a copy. After a change of the engine, run this file to renew it.
import { readFile, writeFile } from "node:fs/promises";
import { argv } from "node:process";
import { fileURLToPath } from "node:url";

const source = new URL("../../../../src/parsers.js", import.meta.url);
export const copy = new URL("../machine/engine.js", import.meta.url);

export const generate = async () => {
  const text = await readFile(source, "utf8");
  const [body, ...rest] = text.split("\nexport {");
  if (rest.length !== 1) throw new Error("The exports have changed.");
  return `// A copy of src/parsers.js, made by code/machine-engine.mjs. Don't edit it.\n${body}`;
};

if (argv[1] === fileURLToPath(import.meta.url))
  await writeFile(copy, await generate());
