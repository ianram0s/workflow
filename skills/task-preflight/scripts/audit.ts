/** Finds where the board disagrees with GitHub and with the clones on this computer. */
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { areaOf, type Config, expandHome, projectOwner } from "./config.ts";
import { daysSince, ghJson, type Item, run } from "./github.ts";
import { parseGitHub } from "./scope.ts";

export const IDLE_DAYS = 7;

export const KINDS = {
  "closed-not-done": "Closed, but not Done on the board",
  "not-on-board": "Issue missing from the board",
  "review-not-set": "Open pull request, but its issue is not In review",
  "open-but-done": "Open, but Done on the board",
  "closed-without-note": "Closed with no pull request and no comment",
  "review-without-pr": "In review with no open pull request",
  "idle-in-progress": `In progress, idle for ${IDLE_DAYS} days or more`,
  "pr-without-issue": "Merged pull request that closes no issue",
  "stale-pr": `Pull request open for ${IDLE_DAYS} days or more`,
  "local-uncommitted": "Uncommitted changes on this computer",
  "local-unpushed": "Commits not pushed to their open pull request",
  "local-no-pr": "Branch with no pull request",
  "local-no-remote": "Repository that exists only on this computer",
} as const;

export type Finding = {
  kind: keyof typeof KINDS;
  text: string;
  /** Set only when there is one right answer, so it can be applied unattended. */
  fix?: { url: string; status: string; area?: string };
};

export type Issue = {
  number: number;
  title: string;
  state: "OPEN" | "CLOSED";
  stateReason: string;
  createdAt: string;
  closedAt: string | null;
  url: string;
  body: string;
  comments: unknown[];
  closedByPullRequestsReferences: unknown[];
};

export type PullRequest = {
  number: number;
  title: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  createdAt: string;
  mergedAt: string | null;
  url: string;
  closingIssuesReferences: { number: number; url: string }[];
  author: { login: string } | null;
};

export type Activity = { repo: string; issues: Issue[]; prs: PullRequest[] };

/** Merged work of this kind needs no issue of its own. */
const SMALL_PR =
  /^(ci|docs|style|test|build|release|chore\((deps|release)\))(\([^)]*\))?!?:|^bump /i;

const isBot = (login: string) => /\[bot\]$|dependabot|renovate/i.test(login);

export async function loadActivity(
  owner: string,
  repo: string,
): Promise<Activity> {
  const [issues, prs] = await Promise.all([
    ghJson<Issue[]>(
      "issue",
      "list",
      "-R",
      `${owner}/${repo}`,
      "--state",
      "all",
      "--limit",
      "200",
      "--json",
      "number,title,state,stateReason,createdAt,closedAt,url,body,comments,closedByPullRequestsReferences",
    ),
    ghJson<PullRequest[]>(
      "pr",
      "list",
      "-R",
      `${owner}/${repo}`,
      "--state",
      "all",
      "--limit",
      "100",
      "--json",
      "number,title,state,createdAt,mergedAt,url,closingIssuesReferences,author",
    ),
  ]);
  return { repo, issues, prs };
}

/** Pure comparison, so every rule can be tested without GitHub. */
export function compare(
  config: Config,
  board: Item[],
  activity: Activity[],
  since: string,
  now = new Date(),
): Finding[] {
  const found: Finding[] = [];
  const repos = new Set(activity.map((entry) => entry.repo));
  const cards = new Map(board.map((item) => [item.url, item]));
  const inReview = new Set<string>();

  for (const { repo, issues, prs } of activity) {
    const area = areaOf(config, repo);
    // A merged pull request can't gain "Closes #1" later, so an issue written
    // afterwards covers it by mentioning its number.
    const mentioned = new Set(
      issues.flatMap((issue) =>
        [...issue.body.matchAll(/(?<![\w/])#(\d+)/g)].map((m) => Number(m[1])),
      ),
    );
    for (const issue of issues) {
      const ref = `${repo}#${issue.number}`;
      if (!cards.has(issue.url) && issue.createdAt.slice(0, 10) >= since) {
        const status = issue.state === "CLOSED" ? "Done" : "Backlog";
        found.push({
          kind: "not-on-board",
          text: `${ref} (${issue.state.toLowerCase()}): ${issue.title}`,
          fix: { url: issue.url, status, area },
        });
      }
      if (
        issue.state === "CLOSED" &&
        issue.stateReason === "COMPLETED" &&
        (issue.closedAt ?? "").slice(0, 10) >= since &&
        !issue.comments.length &&
        !issue.closedByPullRequestsReferences.length
      ) {
        found.push({
          kind: "closed-without-note",
          text: `${ref}: ${issue.title}`,
        });
      }
    }
    for (const pr of prs) {
      const ref = `${repo}#${pr.number}`;
      if (pr.state === "OPEN") {
        for (const issue of pr.closingIssuesReferences) {
          inReview.add(issue.url);
          const status = cards.get(issue.url)?.status;
          if (status !== "In review") {
            found.push({
              kind: "review-not-set",
              text: `${ref} closes #${issue.number}, the board says ${status || "nothing"}`,
              fix: { url: issue.url, status: "In review", area },
            });
          }
        }
        const age = daysSince(pr.createdAt, now);
        if (age >= IDLE_DAYS) {
          found.push({
            kind: "stale-pr",
            text: `${ref}, ${age}d: ${pr.title}`,
          });
        }
      } else if (
        pr.state === "MERGED" &&
        (pr.mergedAt ?? "").slice(0, 10) >= since &&
        !pr.closingIssuesReferences.length &&
        !mentioned.has(pr.number) &&
        !SMALL_PR.test(pr.title) &&
        !isBot(pr.author?.login ?? "")
      ) {
        found.push({ kind: "pr-without-issue", text: `${ref}: ${pr.title}` });
      }
    }
  }

  for (const item of board) {
    if (!repos.has(item.repo)) continue;
    const text = `${item.ref}: ${item.title}`;
    if (item.state === "CLOSED" || item.state === "MERGED") {
      if (item.status !== "Done") {
        found.push({
          kind: "closed-not-done",
          text: `${text} (${item.status || "no status"})`,
          fix: { url: item.url, status: "Done" },
        });
      }
      continue;
    }
    if (item.kind !== "issue") continue;
    if (item.status === "Done") found.push({ kind: "open-but-done", text });
    if (item.status === "In review" && !inReview.has(item.url)) {
      found.push({ kind: "review-without-pr", text });
    }
    if (item.status === "In progress" && item.idleDays >= IDLE_DAYS) {
      found.push({
        kind: "idle-in-progress",
        text: `${text} (${item.idleDays}d)`,
      });
    }
  }
  return found;
}

const git = async (path: string, ...args: string[]) =>
  (await run(["git", "-C", path, ...args])).stdout;

async function checkClone(path: string, owner: string): Promise<Finding[]> {
  const name = basename(path);
  const origin = await git(path, "remote", "get-url", "origin");
  if (!origin) return [{ kind: "local-no-remote", text: name }];
  const remote = parseGitHub(origin);
  if (remote?.owner.toLowerCase() !== owner.toLowerCase()) return [];

  const found: Finding[] = [];
  const dirty = (await git(path, "status", "--porcelain"))
    .split("\n")
    .filter(Boolean);
  if (dirty.length) {
    found.push({ kind: "local-uncommitted", text: `${name}: ${dirty.length}` });
  }
  const branches = await git(
    path,
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads",
  );
  for (const branch of branches.split("\n")) {
    if (!branch || branch === "main" || branch === "master") continue;
    const prs = await ghJson<{ state: string }[]>(
      "pr",
      "list",
      "-R",
      `${owner}/${remote.repo}`,
      "--head",
      branch,
      "--state",
      "all",
      "--json",
      "state",
    );
    if (!prs.length) {
      found.push({ kind: "local-no-pr", text: `${name}: ${branch}` });
      continue;
    }
    const range = `origin/${branch}..${branch}`;
    const ahead = Number(await git(path, "rev-list", "--count", range));
    if (ahead && prs[0]?.state === "OPEN") {
      found.push({
        kind: "local-unpushed",
        text: `${name}: ${branch}, ${ahead} commits`,
      });
    }
  }
  return found;
}

/** Checks one clone, or every clone directly inside a folder. */
export async function checkLocal(root: string, owner: string) {
  const path = expandHome(root);
  const clones = existsSync(join(path, ".git"))
    ? [path]
    : readdirSync(path)
        .map((name) => join(path, name))
        .filter(
          (child) =>
            statSync(child, { throwIfNoEntry: false })?.isDirectory() &&
            existsSync(join(child, ".git")),
        );
  return (await Promise.all(clones.map((c) => checkClone(c, owner)))).flat();
}

/** Repositories the board can track: active, and with issues turned on. */
export async function listRepos(config: Config) {
  type Repo = { name: string; hasIssuesEnabled: boolean };
  const repos = await ghJson<Repo[]>(
    "repo",
    "list",
    projectOwner(config),
    "--no-archived",
    "--limit",
    "200",
    "--json",
    "name,hasIssuesEnabled",
  );
  return repos.filter((repo) => repo.hasIssuesEnabled).map((repo) => repo.name);
}

export function renderFindings(findings: Finding[]) {
  return Object.entries(KINDS)
    .map(([kind, title]) => {
      const group = findings.filter((finding) => finding.kind === kind);
      if (!group.length) return "";
      const lines = group.map(
        (finding) => `- ${finding.text}${finding.fix ? "  [--fix]" : ""}`,
      );
      return `${title} (${group.length})\n${lines.join("\n")}`;
    })
    .filter(Boolean)
    .join("\n\n");
}
