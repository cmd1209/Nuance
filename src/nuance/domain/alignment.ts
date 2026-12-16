export const ALIGNMENT_GENERATOR_VERSION = "alignment-v1";
export const HORIZONTAL_ALIGNMENTS = ["start", "center", "end"] as const;
export const VERTICAL_ALIGNMENTS = ["start", "center", "end"] as const;
export type ContentAlignment = typeof HORIZONTAL_ALIGNMENTS[number];
export interface AlignmentConfiguration { horizontal: ContentAlignment; vertical: ContentAlignment }
export const createAlignmentConfiguration = (): AlignmentConfiguration => ({ horizontal: "start", vertical: "center" });
export function readAlignmentConfiguration(raw: unknown): AlignmentConfiguration {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Choose a valid content alignment.");
  const value = raw as Record<string, unknown>;
  if (Object.keys(value).length !== 2 || !HORIZONTAL_ALIGNMENTS.includes(value.horizontal as ContentAlignment)
    || !VERTICAL_ALIGNMENTS.includes(value.vertical as ContentAlignment)) throw new Error("Choose start, center or end for each alignment axis.");
  return { horizontal: value.horizontal as ContentAlignment, vertical: value.vertical as ContentAlignment };
}
export function resolveAlignment(value: AlignmentConfiguration) {
  const flex = (axis: ContentAlignment) => axis === "center" ? "center" : axis === "start" ? "flex-start" : "flex-end";
  return { ...value, textAlign: value.horizontal, items: flex(value.horizontal), content: flex(value.vertical) };
}
export function alignmentLabel(value: AlignmentConfiguration) {
  const vertical = { start: "Top", center: "Middle", end: "Bottom" }[value.vertical];
  return `${vertical} ${value.horizontal}`;
}
