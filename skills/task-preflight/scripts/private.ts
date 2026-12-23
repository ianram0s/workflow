/**
 * Finds private words in text that is about to become public. The list lives in
 * the config folder, never in this repository: publishing it would leak it.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { configDir } from "./config.ts";

/** One case-insensitive regular expression per line. `#` starts a comment. */
export const parsePatterns = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => new RegExp(line, "giu"));

/** Undefined when there is no list, so callers can say the check was skipped. */
export function loadPatterns(): RegExp[] | undefined {
  const path = join(configDir(), "private-words.txt");
  if (!existsSync(path)) return undefined;
  return parsePatterns(readFileSync(path, "utf8"));
}

export function findPrivate(text: string, patterns: RegExp[]) {
  const found: { line: number; word: string }[] = [];
  text.split("\n").forEach((content, index) => {
    for (const pattern of patterns) {
      for (const match of content.matchAll(pattern)) {
        found.push({ line: index + 1, word: match[0] });
      }
    }
  });
  return found;
}
