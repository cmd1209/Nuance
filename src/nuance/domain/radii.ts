import { readSizingAliases, resolveSizingAliases } from "./sizingAliases";

export const RADII_GENERATOR_VERSION = "sizing-aliases-v1";
export const RADII_FIXED_TOKENS = [{ name: "pill", value: 999, label: "Pill · 999px" }] as const;
export const RADII_ROLES = [
  { id: "radius-size-01", label: "Control corners" },
  { id: "radius-size-02", label: "Card corners" },
  { id: "radius-size-03", label: "Panel corners" },
] as const;
export type RadiiRole = typeof RADII_ROLES[number]["id"];
export type RadiiConfiguration = Record<RadiiRole, string>;
export const createRadiiConfiguration = (): RadiiConfiguration => ({
  "radius-size-01": "size-1", "radius-size-02": "size-2", "radius-size-03": "size-3",
});
export const readRadiiConfiguration = (raw: unknown): RadiiConfiguration => readSizingAliases(raw, RADII_ROLES, "Radii", RADII_FIXED_TOKENS);
export const resolveRadii = (configuration: RadiiConfiguration, tokens: readonly { name: string; value: number }[]) => resolveSizingAliases(configuration, RADII_ROLES, tokens, RADII_FIXED_TOKENS);
