/**
 * Connects this clone to Claude Code on this computer. Everything is a link or
 * a path to this folder, so there is no second copy to keep in sync.
 *
 *   bun run setup            show what would change
 *   bun run setup --write    change it, after a backup
 */
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { configDir } from "../skills/task-preflight/scripts/config.ts";

type Hook = { type: string; command: string; timeout?: number };
type HookGroup = { matcher?: string; hooks: Hook[] };
type Settings = {
  hooks?: Record<string, HookGroup[]>;
  attribution?: unknown;
  [key: string]: unknown;
};

const HOOKS = [
  { event: "SessionStart", file: "board-context.ts", timeout: 30 },
  { event: "UserPromptSubmit", file: "context-handoff.ts", timeout: 15 },
  {
    event: "PreToolUse",
    matcher: "Skill",
    file: "skill-guard.ts",
    timeout: 10,
  },
  {
    event: "PostToolUse",
    matcher: "Skill",
    file: "skill-guard.ts",
    timeout: 10,
  },
];

/** Adds what is missing and leaves every other setting as it was. */
export function mergeSettings(settings: Settings, bun: string, repo: string) {
  const next = structuredClone(settings);
  const hooks = next.hooks ?? {};
  next.hooks = hooks;
  for (const { event, matcher, file, timeout } of HOOKS) {
    const path = join(repo, "hooks", file);
    const groups = hooks[event] ?? [];
    hooks[event] = groups;
    const found = groups
      .filter((group) => group.matcher === matcher)
      .some((g) => g.hooks.some((hook) => hook.command.includes(path)));
    if (found) continue;
    const hook = { type: "command", command: `${bun} ${path}`, timeout };
    groups.push({ ...(matcher && { matcher }), hooks: [hook] });
  }
  // No AI credit in commits or pull requests.
  next.attribution = { commit: "", pr: "", sessionUrl: false };
  return next;
}

if (import.meta.main) {
  const write = Bun.argv.includes("--write");
  const repo = realpathSync(join(import.meta.dir, ".."));
  const claude = join(homedir(), ".claude");
  const steps: { text: string; apply: () => void }[] = [];

  const skills = join(claude, "skills");
  for (const name of readdirSync(join(repo, "skills"))) {
    const link = join(skills, name);
    const target = join(repo, "skills", name);
    if (lstatSync(link, { throwIfNoEntry: false })) {
      if (existsSync(link) && realpathSync(link) === target) continue;
      console.log(`skipped: ${link} already exists and is something else`);
      continue;
    }
    steps.push({
      text: `link the skill ${name}`,
      apply: () => {
        mkdirSync(skills, { recursive: true });
        symlinkSync(target, link);
      },
    });
  }

  const settingsPath = join(claude, "settings.json");
  const before = existsSync(settingsPath)
    ? readFileSync(settingsPath, "utf8")
    : "{}";
  const home = join(homedir(), ".bun/bin/bun");
  // Never the path of one version: it would break when Bun is updated.
  const bun = existsSync(home) ? home : "bun";
  const current = JSON.parse(before) as Settings;
  const merged = mergeSettings(current, bun, repo);
  if (!Bun.deepEquals(current, merged)) {
    steps.push({
      text: `add the hooks and turn off AI credit in ${settingsPath}`,
      apply: () => {
        mkdirSync(join(claude, "backups"), { recursive: true });
        if (existsSync(settingsPath)) {
          const stamp = new Date().toISOString().replace(/\W/g, "");
          const backup = `settings.${stamp}.json`;
          copyFileSync(settingsPath, join(claude, "backups", backup));
        }
        writeFileSync(settingsPath, `${JSON.stringify(merged, null, 2)}\n`);
      },
    });
  }

  const config = join(configDir(), "config.json");
  if (!existsSync(config)) {
    steps.push({
      text: `create ${config} from the example, for you to edit`,
      apply: () => {
        mkdirSync(configDir(), { recursive: true });
        copyFileSync(join(repo, "config.example.json"), config);
      },
    });
  }

  const hooksPath = Bun.spawnSync(
    ["git", "-C", repo, "config", "core.hooksPath"],
    { stderr: "ignore" },
  );
  if (hooksPath.stdout.toString().trim() !== ".githooks") {
    steps.push({
      text: "turn on this repository's commit checks",
      apply: () => {
        Bun.spawnSync([
          "git",
          "-C",
          repo,
          "config",
          "core.hooksPath",
          ".githooks",
        ]);
      },
    });
  }

  const memory = join(claude, "CLAUDE.md");
  const rules = join(repo, "claude/CLAUDE.md").replace(homedir(), "~");
  if (
    !existsSync(memory) ||
    !readFileSync(memory, "utf8").includes(`@${rules}`)
  ) {
    console.log(`by hand: to use my global rules, add this line to ${memory}:
  @${rules}`);
  }

  for (const step of steps) {
    if (write) step.apply();
    console.log(`${write ? "done" : "plan"}: ${step.text}`);
  }
  if (!steps.length) console.log("OK: everything is connected.");
  else if (!write) console.log("Nothing changed. Run again with --write.");
}
