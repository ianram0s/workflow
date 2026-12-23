import type {
  Activity,
  Issue,
  PullRequest,
} from "../skills/task-preflight/scripts/audit.ts";
import type { Config } from "../skills/task-preflight/scripts/config.ts";
import type { Item } from "../skills/task-preflight/scripts/github.ts";

export const config: Config = {
  title: "Personal",
  project: "me/1",
  inbox: "me/backlog",
  areas: [
    { name: "Sites", about: "My websites", repos: ["me.dev"] },
    { name: "Life", about: "Everything else" },
  ],
  others: [
    {
      name: "Acme",
      owner: "acme",
      folders: ["~/projects/acme"],
      skills: ["work-*", "session-wrap"],
    },
  ],
};

export const item = (over: Partial<Item> = {}): Item => ({
  url: "https://github.com/me/me.dev/issues/1",
  owner: "me",
  repo: "me.dev",
  ref: "me.dev#1",
  kind: "issue",
  title: "Fix the footer",
  state: "OPEN",
  status: "Backlog",
  priority: "P2",
  area: "Sites",
  due: "",
  idleDays: 0,
  pullRequests: [],
  ...over,
});

export const issue = (over: Partial<Issue> = {}): Issue => ({
  number: 1,
  title: "Fix the footer",
  state: "OPEN",
  stateReason: "",
  createdAt: "2027-01-05T12:00:00Z",
  closedAt: null,
  url: "https://github.com/me/me.dev/issues/1",
  body: "",
  comments: [],
  closedByPullRequestsReferences: [],
  ...over,
});

export const pr = (over: Partial<PullRequest> = {}): PullRequest => ({
  number: 2,
  title: "feat: a new footer",
  state: "OPEN",
  createdAt: "2027-01-09T12:00:00Z",
  mergedAt: null,
  url: "https://github.com/me/me.dev/pull/2",
  closingIssuesReferences: [],
  author: { login: "me" },
  ...over,
});

export const activity = (
  issues: Issue[],
  prs: PullRequest[] = [],
): Activity[] => [{ repo: "me.dev", issues, prs }];
