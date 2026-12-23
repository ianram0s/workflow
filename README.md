<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/ianram0s-on-dark.svg">
  <img src=".github/assets/ianram0s-on-light.svg" alt="ianram0s" width="180">
</picture>

# workflow

How I plan, track and ship my own work with [Claude Code](https://claude.com/claude-code). Six agent skills, three hooks and one private board cover everything I do outside my job: code, infrastructure, ideas and the dentist appointment.

This is my real setup. The skills on my computer are links to this folder.

## The problem

Working with an agent is fast, and that makes it easy to lose track. A decision stays in a chat I clear the next day. A follow-up goes to a file nobody opens. A month later I can't tell what was done, or why.

I also use the same tool, on the same computer, for a company that has its own board. My passport renewal must never end up there, and their work must never end up here.

## What it looks like

I talk normally, in English or Portuguese:

```
> remind me to renew my passport, it expires on March 12

  Renew the passport
  Backlog · P2 · Life · due 2027-03-12
```

```
> what's on my plate?

  Overdue      Pay the domain renewal, due yesterday
  In review    my-site#14, checks passed, waiting for you to merge
  In progress  infra#6, idle for 8 days

  I'd pay the domain first. It takes five minutes and the site depends on it.
```

## How it works

Every item is an issue on a private GitHub Project. Skills move it along, and finished items stay as history.

```mermaid
flowchart LR
  say([I mention something]) --> capture[task-capture] --> board[(Private board)]
  board --> start[task-start] --> work([Work]) --> ship[task-ship]
  ship -->|pull request, or a closing note| done[(History)]
  board <--> review[task-board]
  work --> wrap[task-wrap] --> board
```

| Skill | What it does |
| --- | --- |
| [`task-capture`](skills/task-capture/SKILL.md) | Turns a sentence into an issue with priority, area and due date |
| [`task-start`](skills/task-start/SKILL.md) | Picks an item, reads it and creates the branch |
| [`task-ship`](skills/task-ship/SKILL.md) | Runs the checks, opens the pull request, and merges only when I ask |
| [`task-board`](skills/task-board/SKILL.md) | Shows what needs a decision, plans the week, finds what was done before |
| [`task-wrap`](skills/task-wrap/SKILL.md) | Ends a session without losing leftovers and decisions |
| [`task-preflight`](skills/task-preflight/SKILL.md) | Checks access and holds the rules the others share |

They all use one script, [`board.ts`](skills/task-preflight/scripts/board.ts), which talks to GitHub through the `gh` command. It has no dependencies.

## Keeping two boards apart

A prompt guides the model, but it can't guarantee anything. So the separation has four layers, and the last one is code:

| Layer | What it does |
| --- | --- |
| [Session note](hooks/board-context.ts) | When a session starts, tells Claude which board the folder belongs to |
| Skill descriptions | Say which work is theirs and which is not |
| [Skill guard](hooks/skill-guard.ts) | Asks me before Claude uses one board's skills in the other's folder |
| [Lock](skills/task-preflight/scripts/scope.ts) | The script refuses to write to a repository that another board tracks |

The topic wins over the folder. If I mention something personal in the middle of company work, it still comes here, after the guard asks me.

## Choices behind the prompts

- **What must not fail is code.** The lock, the private word check and the board audit are tested functions. The skills are for judgment: what deserves an issue, what to do next, how to write it.
- **Skill choice is tested.** Claude picks a skill by its description alone. `bun run evals` says [20 phrases](evals/cases.json) to fresh sessions, in both languages and from both sides, and checks which skill each one picks.
- **The script reports what GitHub has.** After each change it reads the card back, so "done" is an observation and not a hope.
- **Automatic fixes need one right answer.** The audit moves a closed issue to Done by itself. An item that stopped moving is my call, so it only tells me.
- **It stops where the decision is mine.** One issue: just create it. Several: show the list first. Merging and deploying always wait for me.
- **Public by accident is the worst mistake.** The board is private, but an issue in a public repository isn't. The script checks who can see the repository, and refuses the text if it has a word from my private list.
- **Finished work explains itself.** Every closed issue needs a pull request or a note. The audit lists the ones that have neither.

## Install

You need [Bun](https://bun.sh), the [GitHub CLI](https://cli.github.com), a GitHub Project and a private repository for items without a home.

```sh
gh auth refresh -h github.com -s project
gh project create --owner @me --title Personal
gh repo create backlog --private

git clone https://github.com/ianram0s/workflow && cd workflow
bun install
bun run setup             # shows what it would change
bun run setup --write     # links the skills, adds the hooks, backs up your settings
```

Then edit `~/.config/workflow/config.json` with your project, repositories and areas, and let the script build the board:

```sh
bun run board setup --write
bun run board check
```

To use my global rules too, import them in your `~/.claude/CLAUDE.md`. The setup prints the line to add.

Two things stay out of the repository, in `~/.config/workflow/`: that config, and `private-words.txt`, a list of words that must never become public. Each line is a regular expression. A public list of private words would defeat its purpose.

The setup also turns off the AI credit line that Claude Code adds to commits and pull requests. Remove `attribution` from `~/.claude/settings.json` if you want it back.

## What is here

| Path | What it is |
| --- | --- |
| `skills/` | The skills and the board script |
| `hooks/` | The session note, the skill guard, and a reminder to hand off when a session gets long |
| `claude/CLAUDE.md` | The rules I give Claude in every project |
| `evals/` | The phrases that test which skill gets picked |
| `scripts/` | The installer and the private word check |
| `tests/` | Tests for every rule that can be wrong |

`mise run check` runs lint, types, tests, the private word check and a secret scan. The same command runs before a merge.

## License

[MIT](LICENSE). The ianram0s name and logo are not part of the license.
