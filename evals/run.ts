/**
 * Says each phrase to a fresh Claude session and checks which skill it picks
 * first. Claude can only load skills here, so nothing is created or changed.
 *
 *   bun run evals              every phrase
 *   bun run evals passport     only phrases that contain a word
 */
import { homedir } from "node:os";
import {
  expandHome,
  loadConfig,
} from "../skills/task-preflight/scripts/config.ts";
import { matchesSkill } from "../skills/task-preflight/scripts/scope.ts";
import cases from "./cases.json";

const AT_ONCE = 5;
const TIMEOUT_MS = 90_000;

type Case = (typeof cases)[number];
type Block = { type: string; name?: string; input?: { skill?: string } };
type Event = { type: string; message?: { content?: Block[] } };

const other = loadConfig().others[0];
const folders = {
  mine: homedir(),
  other: expandHome(other?.folders[0] ?? "~"),
};

/** The preflights are shared steps, so the skill that matters is the next one. */
const isPreflight = (skill: string) => skill.endsWith("preflight");

async function firstSkill({ from, prompt }: Case) {
  const text = prompt.replace("{other}", other?.name ?? "");
  const child = Bun.spawn(
    [
      "claude",
      "-p",
      text,
      "--tools",
      "Skill",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    {
      cwd: folders[from as keyof typeof folders],
      stderr: "ignore",
      timeout: TIMEOUT_MS,
    },
  );
  let rest = "";
  const decoder = new TextDecoder();
  let preflight = "";
  for await (const chunk of child.stdout) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as Event;
      for (const block of event.message?.content ?? []) {
        if (event.type !== "assistant" || block.name !== "Skill") continue;
        const skill = block.input?.skill ?? "";
        if (isPreflight(skill)) {
          preflight = skill;
          continue;
        }
        child.kill();
        return skill;
      }
    }
  }
  const code = await child.exited;
  if (preflight) return preflight;
  return code ? `failed (${code})` : "none";
}

function passes(expected: string, skill: string) {
  if (expected === "other") return matchesSkill(skill, other?.skills ?? []);
  return skill === expected;
}

const words = Bun.argv.slice(2).join(" ").toLowerCase();
const queue = cases.filter((c) => c.prompt.toLowerCase().includes(words));
const total = queue.length;
let passed = 0;

async function worker() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const skill = await firstSkill(next);
    const ok = passes(next.expect, skill);
    if (ok) passed++;
    const wanted = ok ? "" : `, expected ${next.expect}`;
    console.log(
      `${ok ? "ok  " : "FAIL"} [${next.from}] ${next.prompt} -> ${skill}${wanted}`,
    );
  }
}

await Promise.all(Array.from({ length: AT_ONCE }, worker));
console.log(`\n${passed} of ${total} picked the right skill.`);
process.exitCode = passed === total ? 0 : 1;
