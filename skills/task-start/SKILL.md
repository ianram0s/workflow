---
name: task-start
description: 'Starts work on an item from my personal board, or picks the next one. Reads the issue, moves it to In progress and, for code, creates the branch from an up-to-date main. Use it when the user says what they will work on in their own projects ("let''s do #12", "start the backup task", "what should I do now?", "bora fazer a #3", "começa a próxima", "o que eu faço agora?"), and before writing code in a personal repository. Not for work that belongs to another board, which has its own skills.'
---

# Task start

## Step 0: preflight

Follow the `task-preflight` skill (`../task-preflight/SKILL.md`), unless it already ran in this conversation.

## 1. Find the item

- **The user named it**: a bare number means the repository you are in. For a description, search `board.ts list`.
- **"The next one"**: take the first of overdue or due today, P0, then Next, then Backlog by priority. Say which and why in one line, and go ahead unless the user picks another.
- **No issue yet**: create it with `task-capture`, so the work has something to close.

If two or more items are already In progress, say so: finishing beats starting. The user decides.

## 2. Claim it

```bash
bun ../task-preflight/scripts/board.ts set <url> --status "In progress"
gh issue view <url> --comments
```

Read the issue and every comment before working. They are the brief.

## 3. Create the branch (code only)

Research, setup outside a repository and everyday life have no branch. Do the work and record the result as a comment.

1. The working tree must be clean. If it isn't, show `git status --short` and ask. Never stash, discard or commit changes you didn't make.
2. Branch from an up-to-date `main`:

   ```bash
   git switch main && git pull --ff-only
   git switch -c <type>/<number>-<three-to-five-words>
   ```

   The type follows conventional commits: `bug` is `fix`, `feature` is `feat`, the rest is `chore`, `docs`, `refactor`, `ci` or `test`. Example: `fix/12-footer-overlaps-links`.
3. Read the repository's `AGENTS.md` or `CLAUDE.md`.

Report the item and the branch in one line, then start working. When it is ready, continue with `task-ship`.
