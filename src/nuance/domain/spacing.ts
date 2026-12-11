import { readSizingAliases, resolveSizingAliases } from "./sizingAliases";

/** Spacing aliases reference steps in the design's single sizing scale. */
export const SPACING_GENERATOR_VERSION = "sizing-aliases-v1";
export const SPACING_ROLES = [
  { id: "gap-size-01", label: "Small gap" },
  { id: "gap-size-02", label: "Item gap" },
  { id: "gap-size-03", label: "Layout gap" },
  { id: "padding-card", label: "Card padding" },
  { id: "padding-section", label: "Section padding" },
] as const;
export type SpacingRole = typeof SPACING_ROLES[number]["id"];
export type SpacingConfiguration = Record<SpacingRole, string>;
export const createSpacingConfiguration = (): SpacingConfiguration => ({
  "gap-size-01": "size-1", "gap-size-02": "size-3", "gap-size-03": "size-5", "padding-card": "size-4", "padding-section": "size-6",
});
export const readSpacingConfiguration = (raw: unknown): SpacingConfiguration => readSizingAliases(raw, SPACING_ROLES, "Spacing");
export const resolveSpacing = (configuration: SpacingConfiguration, tokens: readonly { name: string; value: number }[]) => resolveSizingAliases(configuration, SPACING_ROLES, tokens);

/** Keep existing assignments; when the scale shrinks, use its last available step for removed references. */
export function spacingWithinSteps(configuration: SpacingConfiguration, steps: number): SpacingConfiguration {
  return Object.fromEntries(SPACING_ROLES.map(({ id }) => [id, `size-${Math.min(Number(configuration[id].slice(5)), steps)}`])) as SpacingConfiguration;
}
