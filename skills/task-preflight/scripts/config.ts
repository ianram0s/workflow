/** My settings, kept outside this repository because they name private things. */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export type Area = { name: string; about: string; repos?: string[] };

/** A board that is not mine to use here, such as the one at my job. */
export type OtherBoard = {
  name: string;
  owner: string;
  folders: string[];
  /** Names of the skills that work on it. A trailing `*` matches any ending. */
  skills: string[];
};

export type Config = {
  title: string;
  /** The GitHub Project, as `owner/number`. */
  project: string;
  /** Private repository for everything that has no repository of its own. */
  inbox: string;
  areas: Area[];
  others: OtherBoard[];
};

export const configDir = () =>
  process.env.WORKFLOW_CONFIG_DIR ?? join(homedir(), ".config", "workflow");

export const expandHome = (path: string) =>
  resolve(path.replace(/^~(?=\/|$)/, homedir()));

export function parseConfig(text: string): Config {
  const raw = JSON.parse(text) as Partial<Config>;
  if (!/^[^/\s]+\/\d+$/.test(raw.project ?? "")) {
    throw new Error('config: "project" must look like "owner/1".');
  }
  if (!/^[^/\s]+\/[^/\s]+$/.test(raw.inbox ?? "")) {
    throw new Error('config: "inbox" must look like "owner/repository".');
  }
  if (!raw.areas?.length) {
    throw new Error('config: "areas" needs at least one area.');
  }
  return {
    title: raw.title ?? "Work",
    project: raw.project as string,
    inbox: raw.inbox as string,
    areas: raw.areas,
    others: raw.others ?? [],
  };
}

export function loadConfig(): Config {
  const path = join(configDir(), "config.json");
  if (!existsSync(path)) {
    throw new Error(`No config at ${path}. Copy config.example.json there.`);
  }
  return parseConfig(readFileSync(path, "utf8"));
}

export const projectOwner = (config: Config) =>
  config.project.split("/")[0] as string;

export const projectNumber = (config: Config) =>
  Number(config.project.split("/")[1]);

export const areaOf = (config: Config, repo: string) =>
  config.areas.find((area) => area.repos?.includes(repo))?.name;
