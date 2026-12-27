// Runs the pages of the course. Every ```js block must have a marker before it:
//   <!-- run -->               its output must be the next ```text block
//   <!-- varies -->            it must run, but it prints e.g. times
//   <!-- from: PATH -->        it must be a verbatim part of that file
//   <!-- sketch -->            it isn't checked, and the page must say why
// Every ```diff block needs <!-- diff: OLD NEW -->. Paths are relative to the page.
// `node check-prose.mjs --update` writes the real output into the pages.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";

const code = new URL("./", import.meta.url);
const course = new URL("../", import.meta.url);
const update = process.argv.includes("--update");

const run = (source) =>
  new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["--no-warnings", "--max-old-space-size=900", "--input-type=module", "-"],
      { cwd: code, timeout: 60_000 }
    );
    let output = "";
    let problem = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (problem += chunk));
    child.on("close", () => resolve(output.trimEnd() + problem));
    child.stdin.end(source);
  });

// Prettier may break the lines of a page and of a file in different places.
const squeeze = (text) => text.replaceAll(/\s+/gu, "");

const fences =
  /(?:<!-- (?<marker>[^\n]*?) -->\n+)?```(?<language>js|text|diff)\n(?<body>.*?)```/gsu;

const quotes = new Map();

const quote = async (page, path, body) => {
  const url = new URL(path, page);
  const source = squeeze(String(await readFile(url)));
  const text = squeeze(body);
  assert.ok(source.includes(text), `${page}: not in ${path}:\n${body}`);
  quotes.set(url.href, [...(quotes.get(url.href) ?? []), text]);
};

const slug = (heading) =>
  heading
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N} _-]/gu, "")
    .replaceAll(" ", "-");

// While the pages are being written, a link may lead to a page of the future.
const checkLink = (found, page, target) => {
  const message = `${page}: broken link ${target}`;
  if (!found && update) console.warn(message);
  else assert.ok(found, message);
};

const checkLinks = async (page, text) => {
  const prose = text
    .replaceAll(/```.*?```/gsu, "")
    .replaceAll(/`[^`\n]*`/gu, "code");
  for (const [, target] of prose.matchAll(/\]\((?!https?:)([^)]+)\)/gu)) {
    const url = new URL(target, page);
    const { hash } = url;
    url.hash = "";
    checkLink(existsSync(url), page, target);
    if (hash === "" || !existsSync(url)) continue;
    const headings = String(await readFile(url)).matchAll(/^#+ (.*)$/gmu);
    const slugs = [...headings].map(([, heading]) => slug(heading));
    checkLink(slugs.includes(hash.slice(1)), page, target);
  }
};

const checkPage = async (page) => {
  const text = String(await readFile(page));
  await checkLinks(page, text);
  assert.ok(
    !/\b(?:simply|obviously|trivially)\b/iu.test(text),
    `${page}: tone`
  );

  const blocks = [...text.matchAll(fences)];
  const outputs = await Promise.all(
    blocks.map(({ groups }) =>
      ["run", "varies"].includes(groups.marker) ? run(groups.body) : null
    )
  );
  const edits = [];
  let expected = null;
  for (const [index, block] of blocks.entries()) {
    const { marker = "", language, body } = block.groups;
    if (language === "text") {
      if (expected === null) throw new Error(`${page}: stray output\n${body}`);
      const start = block.index + block[0].lastIndexOf(body + "```");
      if (update) edits.push([start, start + body.length, `${expected}\n`]);
      else assert.equal(body.trimEnd(), expected, `${page}: output`);
      expected = null;
      continue;
    }
    if (expected !== null) throw new Error(`${page}: no output for a block`);
    if (language === "js" && marker === "run") expected = outputs[index];
    else if (language === "js" && marker === "varies")
      assert.ok(!outputs[index].includes("Error"), outputs[index]);
    else if (language === "js" && marker.startsWith("from: "))
      await quote(page, marker.slice("from: ".length), body);
    else if (language === "diff" && marker.startsWith("diff: ")) {
      const [, older, newer] = marker.split(" ");
      for (const hunk of body.split(/^@@.*\n/mu)) {
        const side = (sign) =>
          hunk
            .split("\n")
            .filter((line) => line.startsWith(sign) || line.startsWith(" "))
            .map((line) => line.slice(1))
            .join("\n");
        await quote(page, older, side("-"));
        await quote(page, newer, side("+"));
      }
    } else assert.equal(marker, "sketch", `${page}: unmarked block\n${body}`);
  }
  if (expected !== null) throw new Error(`${page}: no output for a block`);
  let result = text;
  for (const [start, end, output] of edits.reverse())
    result = result.slice(0, start) + output + result.slice(end);
  if (result !== text) await writeFile(page, result);
};

// What is left of a file after removing everything which the pages quote.
const unread = async (path, covered) => {
  let rest = squeeze(String(await readFile(new URL(path, code))));
  for (const text of [...covered].sort((a, b) => b.length - a.length))
    rest = rest.replace(text, "\n");
  return rest.trim();
};

export const checkProse = async () => {
  const names = await readdir(course);
  const pages = names.filter((name) => name.endsWith(".md")).sort();
  for (const name of pages) {
    await checkPage(new URL(name, course));
    console.log(`ok - ${name}`);
  }
  const glossary = new URL("../../reference/glossary.md", course);
  if (existsSync(glossary))
    await checkLinks(glossary, String(await readFile(glossary)));

  // Chapter 9 promises that it shows all of v1.0.1, and chapter 12 that every
  // line of the library of today has been shown.
  const quotesOf = (path) => quotes.get(new URL(path, code).href) ?? [];
  const old = "../../../research/probes/engine-v1.0.1.mjs";
  const today = "../../../../src/parsers.js";
  assert.equal(await unread(old, quotesOf(old)), "", "v1.0.1: unread lines");
  console.log("ok - the course quotes every line of v1.0.1");
  const shown = [...quotesOf(today), ...quotesOf(old)].join("\n");
  for (const line of String(await readFile(new URL(today, code))).split("\n"))
    assert.ok(shown.includes(squeeze(line)), `parsers.js: unread line ${line}`);
  console.log("ok - the course quotes every line of src/parsers.js");
};

if (process.argv[1]?.endsWith("check-prose.mjs")) await checkProse();
