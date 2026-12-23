import { describe, expect, test } from "bun:test";
import { compare } from "../skills/task-preflight/scripts/audit.ts";
import type { Item } from "../skills/task-preflight/scripts/github.ts";
import { activity, config, issue, item, pr } from "./fixtures.ts";

const now = new Date("2027-01-10T12:00:00Z");
const audit = (board: Item[], work = activity([])) =>
  compare(config, board, work, "2027-01-01", now);
const kinds = (...args: Parameters<typeof audit>) =>
  audit(...args).map((finding) => finding.kind);

const url = issue().url;
const closed = {
  state: "CLOSED",
  stateReason: "COMPLETED",
  closedAt: "2027-01-08T12:00:00Z",
} as const;

describe("what the audit fixes by itself", () => {
  test("a closed issue goes to Done", () => {
    const [finding] = audit([item({ state: "CLOSED", status: "In progress" })]);
    expect(finding?.fix).toEqual({ url, status: "Done" });
  });
  test("a missing issue is added with its repository's area", () => {
    const [finding] = audit([], activity([issue()]));
    expect(finding?.kind).toBe("not-on-board");
    expect(finding?.fix).toEqual({ url, status: "Backlog", area: "Sites" });
  });
  test("an issue with an open pull request goes to In review", () => {
    const open = pr({ closingIssuesReferences: [{ number: 1, url }] });
    const [finding] = audit(
      [item({ status: "In progress" })],
      activity([issue()], [open]),
    );
    expect(finding?.fix?.status).toBe("In review");
  });
});

describe("what the audit only reports", () => {
  test("a closed issue that says nothing about how it ended", () => {
    const done = [item({ state: "CLOSED", status: "Done" })];
    expect(kinds(done, activity([issue(closed)]))).toEqual([
      "closed-without-note",
    ]);
    const explained = [
      issue({ ...closed, comments: [{}] }),
      issue({ ...closed, closedByPullRequestsReferences: [{}] }),
      issue({ ...closed, stateReason: "NOT_PLANNED" }),
    ];
    for (const entry of explained) {
      expect(kinds(done, activity([entry]))).toEqual([]);
    }
  });
  test("an open issue marked Done", () => {
    const work = activity([issue()]);
    expect(kinds([item({ status: "Done" })], work)).toEqual(["open-but-done"]);
  });
  test("work that stopped", () => {
    const work = activity([issue()]);
    const stopped = item({ status: "In progress", idleDays: 7 });
    expect(kinds([stopped], work)).toEqual(["idle-in-progress"]);
    expect(kinds([item({ status: "In review" })], work)).toEqual([
      "review-without-pr",
    ]);
  });
  test("a merged pull request that no issue mentions", () => {
    const merged = pr({ state: "MERGED", mergedAt: "2027-01-09T12:00:00Z" });
    const board = [item()];
    expect(kinds(board, activity([issue()], [merged]))).toEqual([
      "pr-without-issue",
    ]);
    const mentioned = activity([issue({ body: "Done in #2" })], [merged]);
    expect(kinds(board, mentioned)).toEqual([]);
    const small = { ...merged, title: "docs: fix a typo" };
    expect(kinds(board, activity([issue()], [small]))).toEqual([]);
    const bot = { ...merged, author: { login: "renovate[bot]" } };
    expect(kinds(board, activity([issue()], [bot]))).toEqual([]);
  });
});

test("cards of repositories that were not checked are left alone", () => {
  const elsewhere = item({ repo: "other", state: "CLOSED", status: "Next" });
  expect(kinds([elsewhere])).toEqual([]);
});
