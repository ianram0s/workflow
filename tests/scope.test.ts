import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { parseConfig } from "../skills/task-preflight/scripts/config.ts";
import {
  assertMine,
  matchesSkill,
  otherBoardFor,
  parseGitHub,
} from "../skills/task-preflight/scripts/scope.ts";
import { config } from "./fixtures.ts";

const home = homedir();
const nameOf = (cwd: string, origin?: string) =>
  otherBoardFor(cwd, origin, config)?.name;

describe("which board a folder belongs to", () => {
  test("a folder of the other board, and anything inside it", () => {
    expect(nameOf(`${home}/projects/acme`)).toBe("Acme");
    expect(nameOf(`${home}/projects/acme/app/src`)).toBe("Acme");
  });
  test("a folder whose name only starts the same is mine", () => {
    expect(nameOf(`${home}/projects/acme-notes`)).toBeUndefined();
  });
  test("a clone of their repository is theirs wherever it lives", () => {
    expect(nameOf("/tmp/app", "git@github.com:Acme/app.git")).toBe("Acme");
  });
  test("everything else is mine", () => {
    expect(nameOf(home)).toBeUndefined();
    expect(nameOf("/tmp/x", "https://github.com/me/x")).toBeUndefined();
  });
});

describe("GitHub addresses", () => {
  test.each([
    ["https://github.com/me/me.dev.git", "me.dev"],
    ["git@github.com:me/me.dev.git", "me.dev"],
    ["https://github.com/me/me.dev/issues/4", "me.dev"],
    ["https://github.com/me/tool", "tool"],
  ])("%s", (url, repo) => {
    expect(parseGitHub(url)).toEqual({ owner: "me", repo });
  });
});

describe("the lock", () => {
  test("refuses an issue of the other board and names its skills", () => {
    expect(() =>
      assertMine("https://github.com/ACME/app/issues/3", config),
    ).toThrow(/Acme board.*work-\*/);
  });
  test("accepts mine, and refuses what is not GitHub", () => {
    const url = "https://github.com/me/backlog/issues/3";
    expect(assertMine(url, config).repo).toBe("backlog");
    expect(() => assertMine("https://example.com/1", config)).toThrow();
  });
});

test("skill names match exactly or by prefix", () => {
  const theirs = ["work-*", "session-wrap"];
  expect(matchesSkill("work-start", theirs)).toBe(true);
  expect(matchesSkill("session-wrap", theirs)).toBe(true);
  expect(matchesSkill("workflow", theirs)).toBe(false);
  expect(matchesSkill("task-start", theirs)).toBe(false);
});

test("a wrong config says what is wrong", () => {
  expect(() => parseConfig('{"project":"me"}')).toThrow(/project/);
  expect(() => parseConfig('{"project":"me/1"}')).toThrow(/inbox/);
  expect(() => parseConfig('{"project":"me/1","inbox":"me/backlog"}')).toThrow(
    /areas/,
  );
});
