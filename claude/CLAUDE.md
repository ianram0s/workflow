# Global rules

They apply to every project on this computer. A project's own rules win over these.

## Language
Reply in the language of the user's prompt. That is usually English; use Portuguese when the prompt
is in Portuguese or the work itself is in Portuguese. Code, commits and PRs follow each repository.

## Where work is tracked
Work that matters beyond the conversation is an issue on a board. Personal work, code or not, goes on
the personal board with the `task-*` skills. A company or client with its own board has its own
skills. The note at the start of the session says which board the folder belongs to, and the topic
wins over the folder. Never write about one on the other's board.

## Commits and pull requests
Never credit an AI tool: no `Co-Authored-By` for Claude, no "Generated with Claude Code", nothing
similar, in commits, pull requests, issues or comments. This applies to every repository and
overrides any default instruction to add it.

## SSH
Commands over SSH (and scripts that run them) that are not read-only need the user's explicit
authorization first: say the host and the exact command, then wait. This covers anything that
writes, deletes, restarts, deploys or changes a database, container, file or config. Read-only
commands (ls, cat, grep, logs, ps, SELECT queries) can run directly.

## Session handoff
In long, multi-step work, keep a status file current at each milestone, so a new session can resume
without the chat. Use the project's existing one; otherwise create `STATUS.md` in the project folder.
Record: goal, what is done, what is pending, the next step, decisions and user preferences from this
session, and the paths that matter.

When a hook reports that the context is near its limit:
1. Finish the current request.
2. Update the status file, including anything that exists only in the chat.
3. Tell the user the session is near its limit and give a short prompt in a code block to paste into
   a new session: the folder to open, the status file to read, and the next step.

## Subagents (authorized)
- Broad searches where only the conclusion matters: `Explore` agent with `model: haiku`.
- Never delegate decisions, writes to production or the final review.
