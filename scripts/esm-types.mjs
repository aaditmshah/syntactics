// Node.js requires ES modules to import files with their extensions. Hence, ES
// modules get their own copy of the type declarations.
import { readFileSync, writeFileSync } from "node:fs";

for (const name of ["index", "parsers"]) {
  const source = readFileSync(`dist/${name}.d.ts`, "utf8");
  writeFileSync(
    `dist/${name}.d.mts`,
    source.replace(/"\.\/parsers"/gu, '"./parsers.mjs"')
  );
}
