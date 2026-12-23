/**
 * PreToolUse and PostToolUse hook for the Skill tool. Asks me before Claude uses
 * the skills of one board while working on the other, once per session.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../skills/task-preflight/scripts/config.ts";
import {
  matchesSkill,
  otherBoardFor,
} from "../skills/task-preflight/scripts/scope.ts";

const MINE = ["task-*"];

type Input = {
  hook_event_name: string;
  session_id: string;
  cwd: string;
  tool_input: { skill?: string };
};

try {
  const input = (await Bun.stdin.json()) as Input;
  const skill = input.tool_input.skill?.split(":").at(-1) ?? "";
  const config = loadConfig();
  const git = Bun.spawnSync(
    ["git", "-C", input.cwd, "remote", "get-url", "origin"],
    { stderr: "ignore" },
  );
  const here = otherBoardFor(input.cwd, git.stdout.toString().trim(), config);
  const target = matchesSkill(skill, MINE)
    ? { name: config.title, isHere: !here }
    : config.others
        .filter((other) => matchesSkill(skill, other.skills))
        .map((other) => ({ name: other.name, isHere: other === here }))[0];

  if (target && !target.isHere) {
    const folder = join(tmpdir(), `workflow-${process.getuid?.() ?? 0}`);
    const approved = join(folder, `${input.session_id}-${target.name}`);
    if (input.hook_event_name === "PostToolUse") {
      // It ran, so I said yes: don't ask again in this session.
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      writeFileSync(approved, "");
    } else if (!existsSync(approved)) {
      const place = here?.name ?? config.title;
      console.log(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: `${skill} works on the ${target.name} board, but this folder belongs to ${place}. Use it anyway?`,
          },
        }),
      );
    }
  }
} catch {
  // Without a config there is nothing to guard.
}
