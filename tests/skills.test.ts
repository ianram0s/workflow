import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "../skills");

describe.each(readdirSync(root))("%s", (name) => {
  const path = join(root, name, "SKILL.md");
  const text = readFileSync(path, "utf8");
  const yaml = text.split("---\n")[1] ?? "";
  const meta = Bun.YAML.parse(yaml) as { name: string; description: string };

  test("has the name of its folder", () => {
    expect(meta.name).toBe(name);
  });

  test("has a description that is read to the end", () => {
    // An unquoted " #12" starts a YAML comment and silently cuts the text.
    expect(meta.description).toEndWith(".");
    expect(meta.description).toContain("another board");
    expect(meta.description.length).toBeLessThanOrEqual(1024);
  });

  test("points only to files that exist", () => {
    for (const [, target] of text.matchAll(/`(\.\.\/[^`\s]+\.md)`/g)) {
      expect(existsSync(join(dirname(path), target as string))).toBe(true);
    }
    for (const [, target] of text.matchAll(/^bun (\S+\.ts)/gm)) {
      expect(existsSync(join(dirname(path), target as string))).toBe(true);
    }
  });
});
