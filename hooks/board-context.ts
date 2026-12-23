/**
 * SessionStart hook. Tells Claude which board this folder belongs to, and in one
 * of my repositories, where the board disagrees with GitHub. It never fails a
 * session: without a config or a network it says less, or nothing.
 */
import { realpathSync } from "node:fs";
import { join } from "node:path";
import {
  loadConfig,
  projectOwner,
} from "../skills/task-preflight/scripts/config.ts";
import {
  otherBoardFor,
  parseGitHub,
} from "../skills/task-preflight/scripts/scope.ts";

const AUDIT_TIMEOUT_MS = 20_000;
const BOARD = join(
  import.meta.dir,
  "../skills/task-preflight/scripts/board.ts",
);

async function git(cwd: string, ...args: string[]) {
  const child = Bun.spawn(["git", "-C", cwd, ...args], { stderr: "ignore" });
  return (await new Response(child.stdout).text()).trim();
}

async function auditOf(repo: string, root: string) {
  const child = Bun.spawn(
    ["bun", BOARD, "audit", "--repo", repo, "--local", root],
    { stderr: "ignore", timeout: AUDIT_TIMEOUT_MS },
  );
  const text = (await new Response(child.stdout).text()).trim();
  return (await child.exited) === 2 ? text : "";
}

try {
  const { cwd } = (await Bun.stdin.json()) as { cwd: string };
  const config = loadConfig();
  const folder = realpathSync(cwd);
  const root = await git(folder, "rev-parse", "--show-toplevel");
  const origin = root ? await git(folder, "remote", "get-url", "origin") : "";
  const other = otherBoardFor(folder, origin, config);

  if (other) {
    console.log(
      `Work board: this folder belongs to ${other.name}. Track its work there, with its own skills (${other.skills.join(", ")}). Use the task-* skills here only for something personal the user brings up.`,
    );
  } else {
    const names = config.others
      .map(
        (o) => `${o.name} work goes on its own board (${o.skills.join(", ")})`,
      )
      .join("; ");
    console.log(
      `Work board: this is a personal session, tracked on the "${config.title}" board with the task-* skills. The topic wins over the folder${names ? `: ${names}` : ""}. Work that matters beyond this conversation gets an issue, and its card follows every step.`,
    );
    const repo = parseGitHub(origin);
    if (
      repo &&
      repo.owner.toLowerCase() === projectOwner(config).toLowerCase()
    ) {
      const findings = await auditOf(repo.repo, root);
      if (findings) {
        console.log(
          `\nThe board disagrees with ${repo.repo}:\n\n${findings}\n\nMention this once, briefly. Fix it only when asked.`,
        );
      }
    }
  }
} catch {
  // A missing config or a failed command must never block the session.
}
