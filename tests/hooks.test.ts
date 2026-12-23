import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextSize } from "../hooks/context-handoff.ts";
import { config } from "./fixtures.ts";

const root = mkdtempSync(join(tmpdir(), "workflow-test-"));
const theirs = join(root, "acme");
const mine = join(root, "mine");

beforeAll(() => {
  mkdirSync(theirs);
  mkdirSync(mine);
  const others = config.others.map((o) => ({ ...o, folders: [theirs] }));
  writeFileSync(
    join(root, "config.json"),
    JSON.stringify({ ...config, others }),
  );
});
afterAll(() => rmSync(root, { recursive: true }));

async function hook(file: string, input: object, configDir = root) {
  const child = Bun.spawn(["bun", join(import.meta.dir, "../hooks", file)], {
    stdin: new Blob([JSON.stringify(input)]),
    env: { ...process.env, WORKFLOW_CONFIG_DIR: configDir, TMPDIR: root },
  });
  const text = await new Response(child.stdout).text();
  expect(await child.exited).toBe(0);
  return text;
}

const call = (cwd: string, skill: string, event = "PreToolUse", id = cwd) =>
  hook("skill-guard.ts", {
    hook_event_name: event,
    session_id: id.replaceAll("/", "-"),
    cwd,
    tool_input: { skill },
  });

describe("skill guard", () => {
  test("stays quiet when the skill fits the folder", async () => {
    expect(await call(mine, "task-capture")).toBe("");
    expect(await call(theirs, "work-start")).toBe("");
    expect(await call(mine, "pdf")).toBe("");
  });
  test("asks when it does not", async () => {
    expect(await call(theirs, "task-capture")).toContain('"ask"');
    expect(await call(mine, "session-wrap")).toContain('"ask"');
  });
  test("asks once per session", async () => {
    await call(mine, "work-board", "PostToolUse", "s1");
    expect(await call(mine, "work-start", "PreToolUse", "s1")).toBe("");
    expect(await call(mine, "work-start", "PreToolUse", "s2")).toContain("ask");
  });
});

describe("session start", () => {
  test("names the board of the folder", async () => {
    expect(await hook("board-context.ts", { cwd: theirs })).toContain("Acme");
    const text = await hook("board-context.ts", { cwd: mine });
    expect(text).toContain("personal session");
  });
  test("says nothing without a config", async () => {
    expect(await hook("board-context.ts", { cwd: mine }, mine)).toBe("");
  });
});

test("context size follows the last answer and resets on compaction", () => {
  const usage = (input_tokens: number, isSidechain = false) =>
    JSON.stringify({
      isSidechain,
      message: { usage: { input_tokens, output_tokens: 5 } },
    });
  const compacted = JSON.stringify({ subtype: "compact_boundary" });
  expect(contextSize([usage(100), usage(900, true)].join("\n"))).toBe(105);
  expect(contextSize([usage(100), compacted].join("\n"))).toBe(0);
  expect(contextSize("not json with usage\n")).toBe(0);
});
