/** Everything that talks to GitHub, through the `gh` command and its login. */
import { type Config, projectNumber, projectOwner } from "./config.ts";

export type Verdict =
  | "NO_GH"
  | "NO_AUTH"
  | "NO_PROJECT_SCOPE"
  | "NO_PROJECT_ACCESS"
  | "PUBLIC_BOARD"
  | "PUBLIC_INBOX"
  | "ERROR";

export class BoardError extends Error {
  constructor(
    readonly verdict: Verdict,
    message: string,
  ) {
    super(message);
  }
}

export async function run(command: string[], input?: string) {
  const child = Bun.spawn(command, {
    stdin: input === undefined ? "ignore" : new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { code, stdout: stdout.trim(), stderr: stderr.trim() };
}

export async function gh(args: string[], input?: string) {
  if (!Bun.which("gh")) {
    throw new BoardError("NO_GH", "The GitHub CLI (gh) is not installed.");
  }
  return run(["gh", ...args], input);
}

export async function ghText(...args: string[]) {
  const { code, stdout, stderr } = await gh(args);
  if (code) {
    throw new BoardError(
      "ERROR",
      `gh ${args.slice(0, 2).join(" ")}: ${stderr}`,
    );
  }
  return stdout;
}

export const ghJson = async <T>(...args: string[]) =>
  JSON.parse((await ghText(...args)) || "[]") as T;

type GraphQLError = { message: string; type?: string };

function toBoardError(errors: GraphQLError[], fallback: string) {
  const text = [...new Set(errors.map((e) => e.message))].join(" ") || fallback;
  if (
    errors.some((e) => e.type === "INSUFFICIENT_SCOPES") ||
    /scope/i.test(text)
  ) {
    return new BoardError(
      "NO_PROJECT_SCOPE",
      "This login cannot edit Projects. Run: gh auth refresh -h github.com -s project",
    );
  }
  if (/gh auth login|authentication/i.test(text)) {
    return new BoardError("NO_AUTH", text);
  }
  if (/could not resolve to a projectv2/i.test(text)) {
    return new BoardError("NO_PROJECT_ACCESS", text);
  }
  return new BoardError("ERROR", text);
}

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
) {
  const { code, stdout, stderr } = await gh(
    ["api", "graphql", "--input", "-"],
    JSON.stringify({ query, variables }),
  );
  const body = stdout.startsWith("{")
    ? (JSON.parse(stdout) as { data?: T; errors?: GraphQLError[] })
    : {};
  if (body.errors?.length || code || !body.data) {
    throw toBoardError(body.errors ?? [], stderr);
  }
  return body.data;
}

export type Option = { id: string; name: string };
export type Field = {
  id: string;
  name: string;
  dataType: string;
  options?: Option[];
};
export type View = { id: string; name: string; layout: string };
export type Project = {
  id: string;
  title: string;
  url: string;
  public: boolean;
  fields: Field[];
  views: View[];
};

export async function loadProject(config: Config): Promise<Project> {
  type Response = {
    owner?: {
      projectV2?: Omit<Project, "fields" | "views"> & {
        fields: { nodes: Field[] };
        views: { nodes: View[] };
      };
    };
  };
  const { owner } = await graphql<Response>(
    `query($owner: String!, $number: Int!) {
      owner: repositoryOwner(login: $owner) {
        ... on ProjectV2Owner {
          projectV2(number: $number) {
            id title url public
            views(first: 20) { nodes { id name layout } }
            fields(first: 50) {
              nodes {
                ... on ProjectV2FieldCommon { id name dataType }
                ... on ProjectV2SingleSelectField { options { id name } }
              }
            }
          }
        }
      }
    }`,
    { owner: projectOwner(config), number: projectNumber(config) },
  );
  const project = owner?.projectV2;
  if (!project) {
    throw new BoardError(
      "NO_PROJECT_ACCESS",
      `Project ${config.project} was not found, or this login cannot see it.`,
    );
  }
  return {
    ...project,
    fields: project.fields.nodes,
    views: project.views.nodes,
  };
}

export type Item = {
  url: string;
  owner: string;
  repo: string;
  ref: string;
  kind: "issue" | "pr" | "draft";
  title: string;
  state: string;
  status: string;
  priority: string;
  area: string;
  due: string;
  idleDays: number;
  pullRequests: string[];
};

type RawItem = {
  isArchived: boolean;
  fieldValues: {
    nodes: { name?: string; date?: string; field?: { name: string } }[];
  };
  content?: {
    __typename: string;
    title: string;
    updatedAt: string;
    url?: string;
    number?: number;
    state?: string;
    repository?: { name: string; owner: { login: string } };
    closedByPullRequestsReferences?: { nodes: { url: string }[] };
  };
};

export const daysSince = (stamp: string, now = new Date()) =>
  Math.floor((now.getTime() - new Date(stamp).getTime()) / 86_400_000);

function toItem({ content, fieldValues }: RawItem): Item | undefined {
  if (!content) return undefined;
  const value = (name: string) => {
    const node = fieldValues.nodes.find((n) => n.field?.name === name);
    return node?.name ?? node?.date ?? "";
  };
  const repo = content.repository?.name ?? "";
  return {
    url: content.url ?? "",
    owner: content.repository?.owner.login ?? "",
    repo,
    ref: content.number ? `${repo}#${content.number}` : "draft",
    kind:
      content.__typename === "Issue"
        ? "issue"
        : content.__typename === "PullRequest"
          ? "pr"
          : "draft",
    title: content.title,
    state: content.state ?? "",
    status: value("Status"),
    priority: value("Priority"),
    area: value("Area"),
    due: value("Due"),
    idleDays: daysSince(content.updatedAt),
    pullRequests: (content.closedByPullRequestsReferences?.nodes ?? []).map(
      (pr) => pr.url,
    ),
  };
}

const CARD = `fragment Card on ProjectV2Item {
  isArchived
  fieldValues(first: 20) {
    nodes {
      ... on ProjectV2ItemFieldSingleSelectValue {
        name field { ... on ProjectV2FieldCommon { name } }
      }
      ... on ProjectV2ItemFieldDateValue {
        date field { ... on ProjectV2FieldCommon { name } }
      }
    }
  }
  content {
    __typename
    ... on DraftIssue { title updatedAt }
    ... on Issue {
      title url number state updatedAt
      repository { name owner { login } }
      closedByPullRequestsReferences(first: 5) { nodes { url } }
    }
    ... on PullRequest {
      title url number state updatedAt
      repository { name owner { login } }
    }
  }
}`;

export async function loadItems(config: Config): Promise<Item[]> {
  type Page = {
    owner: {
      projectV2: {
        items: {
          pageInfo: { hasNextPage: boolean; endCursor: string };
          nodes: RawItem[];
        };
      };
    };
  };
  const items: Item[] = [];
  let after: string | null = null;
  do {
    const page: Page = await graphql<Page>(
      `query($owner: String!, $number: Int!, $after: String) {
        owner: repositoryOwner(login: $owner) {
          ... on ProjectV2Owner {
            projectV2(number: $number) {
              items(first: 100, after: $after) {
                pageInfo { hasNextPage endCursor }
                nodes {
                  ...Card
                }
              }
            }
          }
        }
      }
      ${CARD}`,
      { owner: projectOwner(config), number: projectNumber(config), after },
    );
    const { nodes, pageInfo } = page.owner.projectV2.items;
    for (const node of nodes) {
      const item = node.isArchived ? undefined : toItem(node);
      if (item) items.push(item);
    }
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);
  return items;
}

/** Reads one card directly. The list above can lag a few seconds behind a change. */
export async function loadCard(id: string) {
  const { node } = await graphql<{ node: RawItem }>(
    `query($id: ID!) { node(id: $id) { ...Card } }
    ${CARD}`,
    { id },
  );
  return toItem(node) as Item;
}

/** The card of an issue or pull request, created when it is missing. */
export async function ensureCard(project: Project, url: string) {
  type Resource = {
    resource?: {
      id?: string;
      projectItems?: { nodes: { id: string; project: { id: string } }[] };
    };
  };
  const { resource } = await graphql<Resource>(
    `query($url: URI!) {
      resource(url: $url) {
        ... on Issue { id projectItems(first: 20) { nodes { id project { id } } } }
        ... on PullRequest { id projectItems(first: 20) { nodes { id project { id } } } }
      }
    }`,
    { url },
  );
  if (!resource?.id) {
    throw new BoardError("ERROR", `${url} was not found with this login.`);
  }
  const card = resource.projectItems?.nodes.find(
    (node) => node.project.id === project.id,
  );
  if (card) return card.id;
  const added = await graphql<{
    addProjectV2ItemById: { item: { id: string } };
  }>(
    `mutation($project: ID!, $content: ID!) {
      addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
    }`,
    { project: project.id, content: resource.id },
  );
  return added.addProjectV2ItemById.item.id;
}

/** Sets one field of a card. An empty value clears it. */
export async function setField(
  project: Project,
  card: string,
  field: Field,
  value: Record<string, string> | undefined,
) {
  const ids = { project: project.id, item: card, field: field.id };
  if (!value) {
    await graphql(
      `mutation($project: ID!, $item: ID!, $field: ID!) {
        clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) {
          projectV2Item { id }
        }
      }`,
      ids,
    );
    return;
  }
  await graphql(
    `mutation($project: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
      updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: $value }) {
        projectV2Item { id }
      }
    }`,
    { ...ids, value },
  );
}
