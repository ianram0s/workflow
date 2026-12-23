/** Lines that credit an AI tool. My commits and pull requests carry only my name. */
const CREDITS = [
  /^\s*co-authored-by:.*(claude|anthropic|copilot|cursor|codex)/i,
  /generated with .*(claude|copilot|cursor|codex)/i,
];

export const findAttribution = (text: string) =>
  text.split("\n").filter((line) => CREDITS.some((rule) => rule.test(line)));
