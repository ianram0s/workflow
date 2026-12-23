/** Creates or updates the board's fields and views. Never deletes anything. */
import type { Config } from "./config.ts";
import { BoardError, type Field, graphql, type Project } from "./github.ts";

type Choice = { name: string; color: string; description: string };

export const STATUSES: Choice[] = [
  { name: "Backlog", color: "GRAY", description: "Captured, not chosen yet" },
  { name: "Next", color: "BLUE", description: "Chosen for the coming days" },
  { name: "In progress", color: "YELLOW", description: "Being worked on" },
  { name: "In review", color: "ORANGE", description: "Waiting for a decision" },
  { name: "Done", color: "GREEN", description: "Finished, with a note" },
];

export const PRIORITIES: Choice[] = [
  { name: "P0", color: "RED", description: "Today" },
  { name: "P1", color: "ORANGE", description: "This week" },
  { name: "P2", color: "BLUE", description: "Normal" },
  { name: "P3", color: "GRAY", description: "Someday" },
];

const VIEWS = [
  { name: "Board", layout: "BOARD_LAYOUT", filter: "-status:Done" },
  { name: "Due", layout: "TABLE_LAYOUT", filter: "-no:due -status:Done" },
  { name: "History", layout: "TABLE_LAYOUT", filter: "status:Done" },
];

/** What GitHub calls the statuses of a new project. */
const DEFAULT_NAMES: Record<string, string> = { todo: "backlog" };

const key = (name: string) => {
  const lower = name.toLowerCase();
  return DEFAULT_NAMES[lower] ?? lower;
};

/**
 * Options to send for a select field. Reusing an option's id keeps the cards
 * and the automation that point to it. Options I don't know stay at the end.
 */
export function mergeOptions(wanted: Choice[], field?: Field) {
  const current = field?.options ?? [];
  const known = wanted.map((choice) => ({
    ...choice,
    id: current.find((option) => key(option.name) === key(choice.name))?.id,
  }));
  const extra = current
    .filter((option) => !wanted.some((c) => key(c.name) === key(option.name)))
    .map(({ id, name }) => ({ id, name, color: "GRAY", description: "" }));
  return [...known, ...extra];
}

const isCurrent = (wanted: Choice[], field: Field) =>
  wanted.every((c, index) => field.options?.[index]?.name === c.name);

export async function setup(config: Config, project: Project, write: boolean) {
  const steps: { text: string; apply: () => Promise<unknown> }[] = [];
  const field = (name: string) => project.fields.find((f) => f.name === name);

  if (project.title !== config.title) {
    steps.push({
      text: `rename the project "${project.title}" to "${config.title}"`,
      apply: () =>
        graphql(
          `mutation($id: ID!, $title: String!) {
            updateProjectV2(input: { projectId: $id, title: $title }) { projectV2 { id } }
          }`,
          { id: project.id, title: config.title },
        ),
    });
  }

  const areas: Choice[] = config.areas.map((area) => ({
    name: area.name,
    color: "GRAY",
    description: area.about,
  }));
  for (const [name, wanted] of [
    ["Status", STATUSES],
    ["Priority", PRIORITIES],
    ["Area", areas],
  ] as const) {
    const existing = field(name);
    if (existing && existing.dataType !== "SINGLE_SELECT") {
      throw new BoardError(
        "ERROR",
        `The field ${name} is not a single select.`,
      );
    }
    if (existing && isCurrent(wanted, existing)) continue;
    const options = mergeOptions(wanted, existing);
    steps.push({
      text: `${existing ? "update" : "create"} ${name}: ${options.map((o) => o.name).join(", ")}`,
      apply: () =>
        existing
          ? graphql(
              `mutation($id: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
                updateProjectV2Field(input: { fieldId: $id, singleSelectOptions: $options }) { clientMutationId }
              }`,
              { id: existing.id, options },
            )
          : graphql(
              `mutation($id: ID!, $name: String!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
                createProjectV2Field(input: { projectId: $id, name: $name, dataType: SINGLE_SELECT, singleSelectOptions: $options }) { clientMutationId }
              }`,
              { id: project.id, name, options },
            ),
    });
  }

  if (!field("Due")) {
    steps.push({
      text: "create Due, a date",
      apply: () =>
        graphql(
          `mutation($id: ID!) {
            createProjectV2Field(input: { projectId: $id, name: "Due", dataType: DATE }) { clientMutationId }
          }`,
          { id: project.id },
        ),
    });
  }

  for (const { name, layout, filter } of VIEWS) {
    if (project.views.some((view) => view.name === name)) continue;
    steps.push({
      text: `create the view ${name}`,
      apply: async () => {
        type Created = {
          createProjectV2View: { projectV2View: { id: string } };
        };
        const created = await graphql<Created>(
          `mutation($id: ID!, $name: String!, $layout: ProjectV2ViewLayout!) {
            createProjectV2View(input: { projectId: $id, name: $name, layout: $layout }) { projectV2View { id } }
          }`,
          { id: project.id, name, layout },
        );
        await graphql(
          `mutation($id: ID!, $filter: String!) {
            updateProjectV2View(input: { viewId: $id, filter: $filter }) { clientMutationId }
          }`,
          { id: created.createProjectV2View.projectV2View.id, filter },
        );
      },
    });
  }

  for (const step of steps) {
    if (write) await step.apply();
    console.log(`${write ? "done" : "plan"}: ${step.text}`);
  }
  if (!steps.length) console.log("OK: the board is already set up.");
  else if (!write) console.log("Nothing changed. Run again with --write.");
}
