---
name: task-board
description: 'Shows my personal board and helps decide what to do: what is urgent, due, in progress or forgotten. Also plans the week and changes priorities, dates and statuses. Use it when the user asks about their own work or day ("what''s on my plate?", "what do I have this week?", "how is my board?", "let''s plan the week", "o que eu tenho pra fazer?", "o que tá pendente?", "o que vence essa semana?", "prioriza minhas coisas"), or asks what was done before ("when did I change that?", "what did I do last month?"). Not for work that belongs to another board, which has its own skills.'
---

# Task board

## Step 0: preflight

Follow the `task-preflight` skill (`../task-preflight/SKILL.md`), unless it already ran in this conversation.

## 1. Read it

```bash
bun ../task-preflight/scripts/board.ts audit --fix
bun ../task-preflight/scripts/board.ts list --json
```

The audit runs first, so the report is not built on a stale board. For items In review, look at their pull request (`gh pr view <url> --json state,mergeable,statusCheckRollup`).

## 2. Report what needs a decision

In this order, leaving out what is empty:

1. **P0**, and anything overdue or due today
2. **Due this week**
3. **In review**: what is waiting for the user
4. **In progress**: say which have been idle for a week or more
5. **Next**: if there are more than five, nothing is really next, so suggest what goes back
6. **Backlog**: only how many. Name an item only if it has been idle for two months: close it, lower it to P3 or bring it back
7. **What the audit could not fix**, with your suggestion for each

Keep it to one screen. End with one recommendation: what to do next, and why.

Group by area only when the user asks. Errands and code compete for the same hours, so they belong in the same list.

## 3. Change it on request

```bash
bun ../task-preflight/scripts/board.ts set <url> --priority P1 --status Next --due 2027-03-12
gh issue close <url> --reason "not planned" --comment "<why it no longer matters>"
```

To plan a week, propose the moves as a list, apply them after the user agrees, and show the resulting Next.

## 4. Answer "when did I do that?"

Closed issues are the history. Search titles, bodies and comments, then read the closing note:

```bash
gh search issues --owner @me --state closed "<words>"
bun ../task-preflight/scripts/board.ts list --status Done --area <area>
gh issue view <url> --comments
```

Answer with the date, what was done and the link. If it isn't there, say so instead of guessing.
