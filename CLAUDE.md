# workflow

Agent skills, hooks and rules for my own work. This repository is public, and it is also what runs on
my computer: the skills are links to this folder, so an edit here takes effect right away.

- `mise run check` must pass before a push: lint, types, tests, private words and secrets.
- Nothing private in files, commits, issues or pull requests: no company, client, server or personal
  detail. Real settings live in `~/.config/workflow/`. Examples use made-up names, such as Acme.
- After changing a skill's `description`, run `bun run evals`. It is the only part Claude reads
  before choosing a skill.
- Scripts have no runtime dependencies. Rules that can be wrong are pure functions with a test.
- `claude/CLAUDE.md` holds my global rules, imported by `~/.claude/CLAUDE.md`. This file is only about
  this repository.
