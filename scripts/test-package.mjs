// Checks that the built package can be used from ES modules, from CommonJS, and
// from TypeScript. Run `yarn build` before running this script.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "syntactics-"));
const installed = join(directory, "node_modules", "syntactics");

const use = 'const result = parse(text("ab"), "ab");';
const check = 'if (!result.success) throw new Error("failed to parse");';

const files = {
  "use.mjs": `import { parse, text } from "syntactics"; ${use} ${check}`,
  "use.cjs": `const { parse, text } = require("syntactics"); ${use} ${check}`,
  "use.ts": `import { parse, text } from "syntactics"; ${use} ${check}
export const value: "ab" = result.values[0];`
};

const run = (file, ...args) =>
  execFileSync(process.execPath, [file, ...args], {
    cwd: directory,
    stdio: "inherit"
  });

try {
  mkdirSync(installed, { recursive: true });
  cpSync("package.json", join(installed, "package.json"));
  cpSync("dist", join(installed, "dist"), { recursive: true });
  for (const [name, source] of Object.entries(files))
    writeFileSync(join(directory, name), source);

  run("use.mjs");
  run("use.cjs");
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  const options = ["--noEmit", "--strict", "--target", "es2020"];
  run(tsc, ...options, "--moduleResolution", "node", "use.ts");
  run(tsc, ...options, "--module", "node16", "use.ts");
  console.log("The package works in ESM, CommonJS, and TypeScript.");
} finally {
  rmSync(directory, { recursive: true, force: true });
}
