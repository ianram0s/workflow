import { expect, test } from "bun:test";
import { findAttribution } from "../scripts/attribution.ts";
import {
  findPrivate,
  parsePatterns,
} from "../skills/task-preflight/scripts/private.ts";

test("private words are found in any case, with their line", () => {
  const patterns = parsePatterns("# clients\nacme\n\\bAna\\b\n\n");
  expect(findPrivate("one\nfor ACME and ana", patterns)).toEqual([
    { line: 2, word: "ACME" },
    { line: 2, word: "ana" },
  ]);
  expect(findPrivate("a banana", patterns)).toEqual([]);
});

test("AI credit is found, and a person's is not", () => {
  const credited = [
    "Co-Authored-By: Claude <noreply@anthropic.com>",
    "🤖 Generated with [Claude Code](https://claude.com/claude-code)",
  ];
  expect(findAttribution(`fix: x\n\n${credited.join("\n")}`)).toEqual(credited);
  expect(
    findAttribution("feat: ask Claude\n\nCo-authored-by: Ana <ana@me.dev>"),
  ).toEqual([]);
});
