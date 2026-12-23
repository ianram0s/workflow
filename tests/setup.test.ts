import { describe, expect, test } from "bun:test";
import { mergeSettings } from "../scripts/install.ts";
import {
  mergeOptions,
  STATUSES,
} from "../skills/task-preflight/scripts/setup.ts";

test("status options keep their ids, so cards and automation survive", () => {
  const options = mergeOptions(STATUSES, {
    id: "f",
    name: "Status",
    dataType: "SINGLE_SELECT",
    options: [
      { id: "1", name: "Todo" },
      { id: "2", name: "In Progress" },
      { id: "3", name: "Done" },
      { id: "4", name: "Blocked" },
    ],
  });
  expect(options.map(({ id, name }) => [name, id])).toEqual([
    ["Backlog", "1"],
    ["Next", undefined],
    ["In progress", "2"],
    ["In review", undefined],
    ["Done", "3"],
    ["Blocked", "4"],
  ]);
});

describe("Claude Code settings", () => {
  const mine = {
    model: "opus",
    hooks: {
      SessionStart: [{ hooks: [{ type: "command", command: "other.sh" }] }],
    },
  };
  const merged = mergeSettings(mine, "/bin/bun", "/repo");

  test("keep what was there and add the hooks", () => {
    expect(merged.model).toBe("opus");
    expect(merged.hooks?.SessionStart).toHaveLength(2);
    expect(merged.hooks?.PreToolUse?.[0]?.matcher).toBe("Skill");
    expect(merged.attribution).toEqual({
      commit: "",
      pr: "",
      sessionUrl: false,
    });
  });
  test("a second run changes nothing", () => {
    expect(mergeSettings(merged, "/bin/bun", "/repo")).toEqual(merged);
  });
});
