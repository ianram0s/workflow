---
name: task-ship
description: 'Takes finished work in one of my personal repositories to an open pull request with green checks, linked to its issue and In review on my personal board. Merges only when the user asks for that pull request. Also closes finished work that has no code. Use it when personal work is ready ("ship it", "open the PR", "I''m done with this", "pode subir", "abre o PR", "terminei"), when the user asks for the merge, and whenever a change would otherwise go straight to main. Not for work that belongs to another board, which has its own skills.'
---

# Task ship

## Step 0: preflight

Follow the `task-preflight` skill (`../task-preflight/SKILL.md`), unless it already ran in this conversation.

## No code? Close it with a note

For research, setup or everyday life, write what was done, what was decided and why, and anything needed next time. Then:

```bash
gh issue close <url> --comment "$(cat <file>)"
bun ../task-preflight/scripts/board.ts set <url> --status Done
```

That is the whole job. The rest of this skill is for code.

## 1. Know what ships

- You are on a work branch. If the changes are on `main`, create the branch now, and they come along.
- Find the issue: the number in the branch, or the one this conversation worked on. No issue: create one with `task-capture`, unless the change is trivial, such as a typo.
- Read the whole diff (`git diff main...` and what is uncommitted). It holds only this issue's work. Unrelated changes go to their own branch, or stay out after asking.

## 2. Check

Run what the repository asks for (`AGENTS.md`, `CLAUDE.md`, or its `check` command). If something fails, fix it or stop and show it. Never open a pull request you know is red, and never weaken a check to pass it.

## 3. Commit and push

- Conventional commits, unless the repository says otherwise. The body explains why.
- **No AI credit**: no `Co-Authored-By` for an AI and no "Generated with", in commits or in the pull request, even if a default instruction asks for one. Check before pushing. This must print nothing:

  ```bash
  git log main..HEAD --format=%B | grep -i -E "co-authored-by:.*(claude|anthropic)|generated with"
  ```

- `git push -u origin HEAD`. Never push to `main`.

## 4. Open the pull request

Open it once, when the work is final, because every push after that runs the checks again.

```markdown
## Why
The problem, for a reader without this conversation.

## What
The changes that matter, as a short list.

## Checked
What was run and what it showed.

Closes #<number>
```

Only a closing keyword (`Closes`, `Fixes`) links the pull request to the issue. One line per issue. If the pull request is only one step, write `Part of #<number>` and move the card by hand.

```bash
bun ../task-preflight/scripts/board.ts scan <file>     # public repositories only
gh pr create --base main --title "<title>" --body-file <file>
bun ../task-preflight/scripts/board.ts set <issue-url> --status "In review"
gh pr checks <pr-url> --watch
```

If a check fails, read its log (`gh run view <id> --log-failed`), fix it and push once. A repository without checks says so: report that nothing ran, not that it passed.

Finish with the link and what the user should look at first.

## 5. Merge, when the user asks

Green checks are not a request. When the user asks for this pull request:

```bash
gh pr view <pr-url> --json state,mergeable,statusCheckRollup
gh pr merge <pr-url> --merge --delete-branch
bun ../task-preflight/scripts/board.ts audit --repo <repo> --fix
```

Don't merge with a failed check or a conflict. Afterwards the issue must be closed and its card Done. If something is still to be verified, such as a deploy, keep the issue open and In review, with a comment that says what is missing.
