---
name: task-wrap
description: 'Closes a personal work session so nothing is lost when the conversation ends. Records progress on the issues, turns leftovers and loose ideas into new ones on my personal board, and leaves every status right. Use it when the user wraps up their own work ("that''s it for today", "let''s stop here", "what''s left?", "save where we are", "por hoje é isso", "fecha a sessão", "o que ficou pendente?"), before a long conversation is cleared, and after a long task that left follow-ups. Not for work that belongs to another board, which has its own skills.'
---

# Task wrap

## Step 0: preflight

Follow the `task-preflight` skill (`../task-preflight/SKILL.md`), unless it already ran in this conversation.

## 1. Go back over the conversation

Collect from the whole conversation, not only the end:

- **Done**: issues worked on, pull requests, deploys, changes made by hand on a server or in a panel. Changes by hand leave no other trace.
- **Left over**: steps not finished, checks not run, and anything you said you would do and didn't.
- **Noticed**: bugs, risks and cleanups seen while doing something else.
- **Decided**: what the user chose, and why.
- **Ideas**: what the user mentioned without deciding.

Something for another board goes on a separate list, to be recorded there with that board's skills.

Then check the repositories you touched and their clones:

```bash
bun ../task-preflight/scripts/board.ts audit --repo <repo> --local <folder>
```

## 2. Show one list

```
Progress
- infra#4 → comment, stays In progress
New
- Sites · bug · P2 · The contact form accepts an empty message
- Life · P1 · due 2027-03-12 · Send the signed contract
Status
- workflow#1 → In review
Only on this computer
- my-site: 3 uncommitted files
```

A small leftover of an existing issue is a comment on it, not a new issue. A decision goes in the issue it belongs to, or in the repository's documentation when it changes how things work. Ask the user to confirm or edit the list.

## 3. Apply it

- **Progress**: a short comment on each issue with what was done, what is missing and where to continue (branch, file, next command).
- **New issues**: `task-capture`, from step 3.
- **Statuses**: `audit --fix` for what it can fix, `set` for the rest. Work put aside goes back to Next or Backlog, with a comment saying why.
- **Only on this computer**: never commit or push on your own here. Ask whether to ship it, keep it or record it.

If the project keeps a status file, update it too, and link to the issues instead of copying them.

## 4. Close

Run the audit again. Report in a few lines what was recorded, with links, and what still exists only on this computer. End with the first thing to do next time.
