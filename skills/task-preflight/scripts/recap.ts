/** The short daily summary: what is urgent, what is due and what is open. */
import type { Item } from "./github.ts";

const SOON_DAYS = 3;

/** Today as YYYY-MM-DD in this computer's time zone. */
export const localDate = (date = new Date()) =>
  date.toLocaleDateString("sv-SE");

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
};

export type Section = { name: string; items: Item[] };

/** Each item appears once, in the first section that fits. */
export function recap(items: Item[], today: string): Section[] {
  const soon = addDays(today, SOON_DAYS);
  const rules: [string, (item: Item) => boolean][] = [
    ["P0", (item) => item.priority === "P0"],
    ["Overdue", (item) => item.due !== "" && item.due < today],
    ["Due today", (item) => item.due === today],
    ["Due soon", (item) => item.due !== "" && item.due <= soon],
    ["In progress", (item) => item.status === "In progress"],
  ];
  const sections = rules.map(([name]) => ({ name, items: [] as Item[] }));
  for (const item of items) {
    if (item.status === "Done") continue;
    const index = rules.findIndex(([, fits]) => fits(item));
    if (index >= 0) sections[index]?.items.push(item);
  }
  for (const section of sections) {
    section.items.sort((a, b) =>
      (a.due || "9999").localeCompare(b.due || "9999"),
    );
  }
  return sections.filter((section) => section.items.length > 0);
}

export function renderRecap(sections: Section[], today: string) {
  if (!sections.length) return `${today}: nothing urgent, due or in progress.`;
  return [
    today,
    ...sections.flatMap(({ name, items }) => [
      "",
      `${name} (${items.length})`,
      ...items.map(
        (item) => `- ${item.title}${item.due ? `, due ${item.due}` : ""}`,
      ),
    ]),
  ].join("\n");
}
