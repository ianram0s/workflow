/**
 * UserPromptSubmit hook. When a session's context gets large, asks Claude to
 * write a handoff, so a new session can continue without the chat.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LIMIT = Number(process.env.WORKFLOW_HANDOFF_LIMIT ?? 500_000);
/** Remind again each time the context grows by this much. */
const STEP = 50_000;

type Entry = {
  subtype?: string;
  isSidechain?: boolean;
  message?: { usage?: Record<string, unknown> };
};

/** Tokens in context after the last answer, or 0 right after a compaction. */
export function contextSize(transcript: string) {
  let size = 0;
  for (const line of transcript.split("\n")) {
    // Most lines matter to neither rule, and parsing them all is slow.
    if (!line.includes('"usage"') && !line.includes("compact_boundary")) {
      continue;
    }
    let entry: Entry;
    try {
      entry = JSON.parse(line) as Entry;
    } catch {
      continue;
    }
    if (entry.subtype === "compact_boundary") size = 0;
    const usage = entry.message?.usage;
    if (!usage || entry.isSidechain) continue;
    const total = [
      "input_tokens",
      "cache_read_input_tokens",
      "cache_creation_input_tokens",
      "output_tokens",
    ].reduce((sum, key) => sum + (Number(usage[key]) || 0), 0);
    size = total || size;
  }
  return size;
}

if (import.meta.main) {
  try {
    const input = (await Bun.stdin.json()) as {
      transcript_path: string;
      session_id: string;
    };
    const size = contextSize(readFileSync(input.transcript_path, "utf8"));
    const folder = join(homedir(), ".claude/state/context-handoff");
    const mark = join(folder, input.session_id);
    const level = String(Math.floor((size - LIMIT) / STEP));
    if (size < LIMIT) {
      rmSync(mark, { force: true });
    } else if (!existsSync(mark) || readFileSync(mark, "utf8") !== level) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(mark, level);
      const tokens = `${Math.floor(size / 1000)}k`;
      console.log(
        JSON.stringify({
          systemMessage: `Context at ${tokens}: time to hand off to a new session.`,
          hookSpecificOutput: {
            hookEventName: "UserPromptSubmit",
            additionalContext: `Session context is at about ${tokens} tokens. Do what the user asked first. Then follow "Session handoff" in the global CLAUDE.md: update the status file, tell the user the session is near its limit, and give the prompt to paste into a new session.`,
          },
        }),
      );
    }
  } catch {
    // Never block a prompt because of this reminder.
  }
}
