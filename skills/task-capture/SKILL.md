---
name: task-capture
description: 'Records something on my personal board as an issue, with priority, area and due date, in the right repository. For code and for everyday life. Use it when the user wants to remember or track something of their own ("note this down", "remind me to", "add a task", "open an issue", "I had an idea", "anota isso", "me lembra de", "cria uma tarefa", "preciso pagar", "coloca no board"), when they report something already done that belongs in the history, and when personal work comes up mid-task that should not be lost. Not for work that belongs to another board, which has its own skills.'
---

# Task capture

Capturing must cost less than remembering. Take what the user said, fill in the rest, and report in one line.

## Step 0: preflight

Follow the `task-preflight` skill (`../task-preflight/SKILL.md`), unless it already ran in this conversation.

## 1. Look for it first

```bash
bun ../task-preflight/scripts/board.ts list
```

If an open item already covers it, add a comment or change its card, and say so. Create an issue only for something new.

## 2. Decide the fields

Infer them and state your choice. Ask only when a wrong guess would matter.

- **Repository**: the one it changes. No repository, or a private subject: leave `--repo` out, and it goes to the inbox.
- **Type**: `bug`, `feature`, `chore`, `research` when the result is knowledge, `idea` when nothing is decided. Everyday life needs no type.
- **Priority**: what the user said. Otherwise P2, or P3 for an idea. P0 only if it can't wait until tomorrow.
- **Area**: from the preflight. A repository sets its own.
- **Due**: only a date the user gave or a real deadline. Turn "Friday" into a date and repeat it back, because a wrong date is worse than none.

## 3. Write it

The title is an action: "Renew the passport", not "Passport".

**Everyday life**: the title is usually enough. Add a body only for facts the user gave that will be needed later, such as an address, an amount or a protocol number.

**Projects**: enough for someone without this conversation to act on it. Leave out empty sections, and keep an idea to a few lines.

```markdown
## Context
Why it matters and what was seen: error lines, links, commits.

## What to do
The change, or the question to answer.

## Done when
The result that can be observed.
```

## 4. Create it

```bash
bun ../task-preflight/scripts/board.ts new --title "<title>" --priority <P> [--repo <repo>] [--type <type>] [--area <area>] [--due <date>] [--body-file <file>]
```

Report one line: title, priority, due date if any, and the link. For several items, list them first as `area · priority · title` and create them after the user agrees.

## Already done

When the user says they finished something that has no issue ("I changed the router", "paguei o seguro"), record it for the history: create it with `--status Done`, then close it with what they said.

```bash
gh issue close <url> --comment "<what was done, when, and what to know next time>"
```

Do this for what is worth finding again. Not every errand needs a record.
