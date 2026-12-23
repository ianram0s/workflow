import { expect, test } from "bun:test";
import { recap, renderRecap } from "../skills/task-preflight/scripts/recap.ts";
import { item } from "./fixtures.ts";

const today = "2027-01-30";

test("each item shows once, in its most urgent section", () => {
  const sections = recap(
    [
      item({ title: "late and urgent", priority: "P0", due: "2027-01-01" }),
      item({ title: "late", due: "2027-01-29" }),
      item({ title: "today", due: today }),
      item({ title: "next month, but soon", due: "2027-02-02" }),
      item({ title: "far away", due: "2027-02-03" }),
      item({ title: "open", status: "In progress" }),
      item({ title: "finished", priority: "P0", status: "Done" }),
    ],
    today,
  );
  expect(
    sections.map(({ name, items }) => [name, items.map((i) => i.title)]),
  ).toEqual([
    ["P0", ["late and urgent"]],
    ["Overdue", ["late"]],
    ["Due today", ["today"]],
    ["Due soon", ["next month, but soon"]],
    ["In progress", ["open"]],
  ]);
});

test("a quiet day still says something", () => {
  expect(renderRecap(recap([item()], today), today)).toContain("nothing");
});
