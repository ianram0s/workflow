/** Decides which board a folder or a GitHub link belongs to. */
import { sep } from "node:path";
import { type Config, expandHome, type OtherBoard } from "./config.ts";

export type GitHubRef = { owner: string; repo: string };

/** Owner and repository in a GitHub URL or git remote. Repository names can have dots. */
export function parseGitHub(url: string): GitHubRef | undefined {
  const match = url.trim().match(/github\.com[:/]([^/\s]+)\/([^/\s]+)/);
  if (!match) return undefined;
  return {
    owner: match[1] as string,
    repo: (match[2] as string).replace(/\.git$/, ""),
  };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const isInside = (path: string, folder: string) => {
  const root = expandHome(folder);
  return path === root || path.startsWith(root + sep);
};

/** The other board that owns this folder, or undefined when the work is mine. */
export function otherBoardFor(
  cwd: string,
  origin: string | undefined,
  config: Config,
): OtherBoard | undefined {
  const owner = origin && parseGitHub(origin)?.owner;
  return config.others.find(
    (other) =>
      (owner && same(owner, other.owner)) ||
      other.folders.some((folder) => isInside(cwd, folder)),
  );
}

/** Stops a write to a repository that another board tracks. */
export function assertMine(url: string, config: Config): GitHubRef {
  const ref = parseGitHub(url);
  if (!ref) throw new Error(`${url} is not a GitHub issue or pull request.`);
  const other = config.others.find((entry) => same(entry.owner, ref.owner));
  if (other) {
    throw new Error(
      `${ref.owner}/${ref.repo} is tracked on the ${other.name} board. Use its skills: ${other.skills.join(", ")}.`,
    );
  }
  return ref;
}

/** Whether a skill name matches a list such as ["work-*", "session-wrap"]. */
export const matchesSkill = (skill: string, patterns: string[]) =>
  patterns.some((pattern) =>
    pattern.endsWith("*")
      ? skill.startsWith(pattern.slice(0, -1))
      : skill === pattern,
  );
