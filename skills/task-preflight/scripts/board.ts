#!/usr/bin/env bun
/**
 * Reads and updates my GitHub Project. Fields and options go by name, so no
 * skill ever needs a project id.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  checkLocal,
  compare,
  listRepos,
  loadActivity,
  renderFindings,
} from "./audit.ts";
import { areaOf, type Config, loadConfig, projectOwner } from "./config.ts";
import {
  BoardError,
  ensureCard,
  type Field,
  gh,
  ghText,
  graphql,
  type Item,
  loadCard,
  loadItems,
  loadProject,
  type Project,
  setField,
} from "./github.ts";
import { findPrivate, loadPatterns } from "./private.ts";
import { localDate, recap, renderRecap } from "./recap.ts";
import { assertMine } from "./scope.ts";
import { setup } from "./setup.ts";

const HELP = `board.ts <command>

  check                       can this login edit the board, and is it private?
  setup [--write]             create or update the board's fields and views
  list [filters] [--json]     open items, most urgent first
  recap [--json]              P0, due and in-progress items
  new --title T [fields]      create an issue and its card in one step
  set <url> [fields]          change a card, adding it when it is missing
  scan <file>...              look for private words before publishing a text
  audit [--fix] [--json]      where the board disagrees with GitHub

  fields:  --status S --priority P0..P3 --area A --due YYYY-MM-DD|none
  new:     --repo R (default: the inbox) --type bug|feature|chore|research|idea
           --body-file FILE
  filters: --status S... --area A --repo R... --all (include Done)
  audit:   --repo R... --local FOLDER --since YYYY-MM-DD`;

const TYPES: Record<string, [color: string, description: string]> = {
  bug: ["d73a4a", "Something that should work does not"],
  feature: ["0e8a16", "New behavior, or a visible improvement"],
  chore: ["c5def5", "Maintenance, setup, cleanup"],
  research: ["5319e7", "The result is knowledge, not code"],
  idea: ["fbca04", "Not decided yet"],
};

const { values: flags, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    all: { type: "boolean" },
    area: { type: "string" },
    "body-file": { type: "string" },
    due: { type: "string" },
    fix: { type: "boolean" },
    help: { type: "boolean", short: "h" },
    json: { type: "boolean" },
    local: { type: "string" },
    priority: { type: "string" },
    repo: { type: "string", multiple: true },
    since: { type: "string" },
    status: { type: "string", multiple: true },
    title: { type: "string" },
    type: { type: "string" },
    write: { type: "boolean" },
  },
});

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const repoName = (repo: string) => repo.split("/").at(-1) as string;

type Values = Partial<Record<"Status" | "Priority" | "Area" | "Due", string>>;

/** Turns names into the ids GitHub wants, failing before anything is written. */
function resolve(project: Project, values: Values) {
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => {
      const field = project.fields.find((f) => f.name === name);
      if (!field) {
        throw new BoardError("ERROR", `No field ${name}. Run: board.ts setup`);
      }
      return { field, value: toFieldValue(field, value) };
    });
}

function toFieldValue(
  field: Field,
  value: string,
): Record<string, string> | undefined {
  if (same(value, "none")) return undefined;
  if (field.dataType === "DATE") {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) &&
      new Date(`${value}T12:00:00Z`).toISOString().startsWith(value);
    if (!valid) {
      throw new BoardError("ERROR", `"${value}" is not a YYYY-MM-DD date.`);
    }
    return { date: value };
  }
  const option = field.options?.find((o) => same(o.name, value));
  if (!option) {
    const names = field.options?.map((o) => o.name).join(", ");
    throw new BoardError("ERROR", `${field.name} can be: ${names}.`);
  }
  return { singleSelectOptionId: option.id };
}

async function updateCard(project: Project, url: string, values: Values) {
  const changes = resolve(project, values);
  const card = await ensureCard(project, url);
  for (const { field, value } of changes) {
    await setField(project, card, field, value);
  }
  return card;
}

const fieldFlags = (): Values => ({
  Status: flags.status?.at(-1),
  Priority: flags.priority,
  Area: flags.area,
  Due: flags.due,
});

const isPublic = async (repo: string) =>
  (await ghText("api", `repos/${repo}`, "--jq", ".private")) !== "true";

async function check(config: Config) {
  const project = await loadProject(config);
  const { viewer } = await graphql<{ viewer: { login: string } }>(
    "query { viewer { login } }",
  );
  if (project.public) {
    throw new BoardError("PUBLIC_BOARD", `${project.url} is public.`);
  }
  if (await isPublic(config.inbox)) {
    throw new BoardError("PUBLIC_INBOX", `${config.inbox} is public.`);
  }
  console.log(`OK
${viewer.login} can edit "${project.title}" (private): ${project.url}
Inbox, for everything without a repository: ${config.inbox}
Areas:`);
  for (const { name, about, repos } of config.areas) {
    console.log(`- ${name}: ${about} (${repos?.join(", ") || "inbox"})`);
  }
}

function printItems(items: Item[]) {
  for (const item of items) {
    const cells = [
      item.status.padEnd(11),
      (item.priority || "-").padEnd(2),
      (item.area || "-").padEnd(9),
      (item.due || "-").padEnd(10),
      item.ref.padEnd(18),
      `${item.idleDays}d`.padStart(4),
      item.title,
    ];
    console.log(cells.join("  "));
  }
  console.log(`(${items.length} items)`);
}

async function list(config: Config) {
  const order = ["In progress", "In review", "Next", "Backlog", "Done"];
  const { status, area, repo } = flags;
  const items = (await loadItems(config))
    .filter((item) =>
      status?.length
        ? status.some((name) => same(name, item.status))
        : flags.all || item.status !== "Done",
    )
    .filter((item) => !area || same(area, item.area))
    .filter((item) => !repo || repo.some((r) => same(repoName(r), item.repo)))
    .sort(
      (a, b) =>
        order.indexOf(a.status) - order.indexOf(b.status) ||
        (a.priority || "P9").localeCompare(b.priority || "P9") ||
        (a.due || "9999").localeCompare(b.due || "9999"),
    );
  if (flags.json) console.log(JSON.stringify(items, null, 2));
  else printItems(items);
}

/** Throws when a text for a public place names something private. */
function assertPublishable(text: string, where: string) {
  const patterns = loadPatterns();
  if (!patterns) {
    throw new BoardError(
      "ERROR",
      `${where} is public and there is no private-words.txt to check against.`,
    );
  }
  const found = findPrivate(text, patterns);
  if (found.length) {
    const words = [...new Set(found.map((f) => f.word))].join(", ");
    throw new BoardError(
      "ERROR",
      `${where} is public and the text has private words: ${words}. Reword it, or use the inbox.`,
    );
  }
}

async function create(config: Config) {
  const title = flags.title?.trim();
  if (!title) throw new BoardError("ERROR", "new needs --title.");
  const wanted = flags.repo?.at(-1) ?? config.inbox;
  const repo = wanted.includes("/")
    ? wanted
    : `${projectOwner(config)}/${wanted}`;
  assertMine(`https://github.com/${repo}`, config);
  if (flags.type && !TYPES[flags.type]) {
    throw new BoardError("ERROR", `--type: ${Object.keys(TYPES).join(", ")}.`);
  }

  const file = flags["body-file"];
  const body = file ? readFileSync(file, "utf8") : "";
  if (await isPublic(repo)) assertPublishable(`${title}\n${body}`, repo);

  const values: Values = {
    ...fieldFlags(),
    Status: flags.status?.at(-1) ?? "Backlog",
    Priority: flags.priority ?? "P2",
    Area: flags.area ?? areaOf(config, repoName(repo)),
  };
  const project = await loadProject(config);
  resolve(project, values);

  const args = ["issue", "create", "-R", repo, "--title", title];
  if (flags.type) {
    const [color, description] = TYPES[flags.type] as [string, string];
    // Fails when the label is already there, which is fine.
    await gh([
      ...["label", "create", flags.type, "-R", repo],
      ...["--color", color, "--description", description],
    ]);
    args.push("--label", flags.type);
  }
  const { code, stdout, stderr } = await gh(
    [...args, "--body-file", "-"],
    body,
  );
  if (code) throw new BoardError("ERROR", stderr);
  const url = stdout.split("\n").at(-1) as string;
  await printCard(await updateCard(project, url, values));
}

/** Reads the card back, so what is reported is what GitHub has. */
async function printCard(card: string) {
  const { title, url, status, priority, area, due } = await loadCard(card);
  const fields = [status, priority, area, due && `due ${due}`].filter(Boolean);
  console.log(`${title}\n${fields.join(" · ")}\n${url}`);
}

async function set(config: Config, url: string | undefined) {
  if (!url) throw new BoardError("ERROR", "set needs the issue's URL.");
  assertMine(url, config);
  await printCard(
    await updateCard(await loadProject(config), url, fieldFlags()),
  );
}

function scan(files: string[]) {
  if (!files.length) throw new BoardError("ERROR", "scan needs a file.");
  for (const file of files) assertPublishable(readFileSync(file, "utf8"), file);
  console.log("OK: no private words.");
}

async function audit(config: Config) {
  const owner = projectOwner(config);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);
  const since = flags.since ?? localDate(thirtyDaysAgo);
  const [board, repos] = await Promise.all([
    loadItems(config),
    flags.repo?.map(repoName) ?? listRepos(config),
  ]);
  const [activity, local] = await Promise.all([
    Promise.all(repos.map((repo) => loadActivity(owner, repo))),
    flags.local ? checkLocal(flags.local, owner) : [],
  ]);
  let open = [...compare(config, board, activity, since), ...local];

  if (flags.fix) {
    const project = await loadProject(config);
    const fixed = open.filter((finding) => finding.fix);
    open = open.filter((finding) => !finding.fix);
    for (const { fix, text } of fixed) {
      if (!fix) continue;
      await updateCard(project, fix.url, {
        Status: fix.status,
        Area: fix.area,
      });
      if (!flags.json) console.log(`fixed: ${text} -> ${fix.status}`);
    }
  }
  if (flags.json) console.log(JSON.stringify(open, null, 2));
  else console.log(renderFindings(open) || "OK: the board matches GitHub.");
  if (open.length) process.exitCode = 2;
}

const command = positionals[0];
try {
  if (!command || flags.help) {
    console.log(HELP);
  } else {
    const config = loadConfig();
    if (command === "check") await check(config);
    else if (command === "setup") {
      await setup(config, await loadProject(config), flags.write ?? false);
    } else if (command === "list") await list(config);
    else if (command === "recap") {
      const today = localDate();
      const sections = recap(await loadItems(config), today);
      console.log(
        flags.json
          ? JSON.stringify(sections, null, 2)
          : renderRecap(sections, today),
      );
    } else if (command === "new") await create(config);
    else if (command === "set") await set(config, positionals[1]);
    else if (command === "scan") scan(positionals.slice(1));
    else if (command === "audit") await audit(config);
    else throw new BoardError("ERROR", `Unknown command.\n\n${HELP}`);
  }
} catch (error) {
  if (command === "check") {
    console.log(error instanceof BoardError ? error.verdict : "ERROR");
  }
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
