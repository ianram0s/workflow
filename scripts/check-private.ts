/**
 * Stops private words from entering this public repository.
 *
 *   bun scripts/check-private.ts             every tracked file
 *   bun scripts/check-private.ts --staged    only what is about to be committed
 *   bun scripts/check-private.ts --message F a commit message, and its trailers
 */
import { readFileSync } from "node:fs";
import {
  findPrivate,
  loadPatterns,
} from "../skills/task-preflight/scripts/private.ts";
import { findAttribution } from "./attribution.ts";

const git = (...args: string[]) =>
  Bun.spawnSync(["git", ...args]).stdout.toString();

const patterns = loadPatterns();
const [mode, messageFile] = Bun.argv.slice(2);
const problems: string[] = [];

if (mode === "--message" && messageFile) {
  const message = readFileSync(messageFile, "utf8").replace(/^#.*$/gm, "");
  for (const line of findAttribution(message)) {
    problems.push(`commit message credits an AI tool: ${line}`);
  }
  for (const { word } of findPrivate(message, patterns ?? [])) {
    problems.push(`commit message has a private word: ${word}`);
  }
} else {
  const staged = mode === "--staged";
  const files = (
    staged
      ? git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
      : git("ls-files", "-z")
  )
    .split("\0")
    .filter(Boolean);
  for (const file of files) {
    const text = staged ? git("show", `:${file}`) : await Bun.file(file).text();
    for (const { line, word } of findPrivate(
      `${file}\n${text}`,
      patterns ?? [],
    )) {
      problems.push(`${file}:${line - 1} has a private word: ${word}`);
    }
  }
}

if (!patterns) {
  console.log("No private-words.txt here, so private words were not checked.");
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
