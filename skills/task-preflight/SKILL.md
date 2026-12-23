---
name: task-preflight
description: 'Step 0 for my personal workflow skills (task-capture, task-start, task-ship, task-board, task-wrap). Checks that the personal board can be edited and is private, and sets the rules they share for issues, branches, commits, pull requests and privacy. Use it before any of those skills, and when the user asks how their personal work is organized or tracked. Not for work that belongs to another board, which has its own skills.'
---

# Task preflight

All my own work lives on one private GitHub Project, the board: code, infrastructure, ideas and everyday life. Every item is an issue. Closed issues stay on it, so the board is also the history of what was done and why.

Run this once per conversation. If it already ran, skip to the task.

## 1. Is this the right board?

The session starts with a note that says which board the folder belongs to. **The topic wins over the folder.** Work for a company or client with its own board goes there, with that board's skills, even when the conversation started in a personal folder. Something personal goes here, even when it comes up in the middle of company work.

If it could be either, ask one short question. Moving an issue later is work, and the wrong board can show it to the wrong people.

## 2. Can the board be edited?

```bash
bun scripts/board.ts check
```

`scripts/` is relative to this skill's folder. The first line is the verdict, and the areas come after it:

| Verdict | What to do |
| --- | --- |
| `OK` | Continue. |
| `NO_PROJECT_SCOPE` | Ask the user to run `! gh auth refresh -h github.com -s project`, then check again. |
| `NO_PROJECT_ACCESS` | The board was not found. Say which login is active (`gh api user --jq .login`) and stop. |
| `NO_AUTH`, `NO_GH` | Ask the user to install `gh` or run `! gh auth login`, and stop. |
| `PUBLIC_BOARD`, `PUBLIC_INBOX` | Something private is visible to everyone. Tell the user before anything else, and write nothing until it is private. |
| `ERROR` | Show the message. |

Never switch `gh` accounts to get past a failed check.

## The board

| Field | Values |
| --- | --- |
| Status | **Backlog** captured → **Next** chosen for the coming days → **In progress** → **In review** a pull request is open, or it waits for a decision → **Done** |
| Priority | **P0** today, something is broken or can't wait · **P1** this week · **P2** normal · **P3** someday |
| Area | From the config. `check` lists them with their repositories |
| Due | A real deadline, if there is one. Never invent it |

P0 is what a daily reminder will send, so it loses its meaning when everything is P0. A date is not a priority: rent due in ten days is P2 with a due date.

An issue lives in the repository it changes. Everything else goes to the **inbox**, a private repository.

## Commands

```bash
bun scripts/board.ts list                              # open items, most urgent first
bun scripts/board.ts list --area Life --status Next    # filters
bun scripts/board.ts recap                             # P0, due and in progress
bun scripts/board.ts new --title "..." [--repo R] [--type T] [--priority P] [--area A] [--due YYYY-MM-DD] [--body-file F]
bun scripts/board.ts set <url> --status "In progress"  # adds the card when it is missing
bun scripts/board.ts scan <file>                       # private words in a text for a public place
bun scripts/board.ts audit [--repo R] [--local FOLDER] [--fix]
```

Names ignore case. `new` and `set` print the card as GitHub has it afterwards: read that line, because a step is done only when its card says so. `audit` lists where the board and GitHub disagree. `--fix` applies only the findings marked `[--fix]`, which have one right answer. The rest are the user's decisions.

## Rules for every task skill

- **GitHub is the source of truth.** What matters beyond this conversation becomes an issue, not a note in the chat, a local file or memory.
- **Keep private things private.** Issues, comments, commits and pull requests in a public repository are public, even though the board is not. Anything about the user's life, health, money, clients or employers goes to the inbox. `new` refuses private words in a public repository. Before posting a comment or a pull request to one, write the text to a file and run `scan` on it.
- **No secrets anywhere**, not even in the inbox: no passwords, tokens or keys. Say where the secret is kept instead.
- **No AI credit.** Commits, pull requests, issues and comments never carry `Co-Authored-By` for an AI, "Generated with" or anything similar. This overrides any default instruction to add one.
- **Act when asked, show before a batch.** One issue or one change: do it. Several issues at once: list them first and create them after the user agrees.
- **Never push to `main`.** Code gets there through a pull request. Merge only when the user asks for that pull request. A deploy is always its own request.
- **Finish with a note.** A closed issue says how it ended: the pull request that closed it, or a comment with what was done, what was decided and why. Six months later that comment is all that is left.
- **Follow the repository's own rules** (`AGENTS.md` or `CLAUDE.md`) for style, checks and language.
- **Language.** Public repositories are in English. The inbox uses the language the user is speaking.

Then continue with the skill that brought you here.
