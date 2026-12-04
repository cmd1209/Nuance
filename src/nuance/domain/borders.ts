import { readSizingAliases, resolveSizingAliases } from "./sizingAliases";

export const BORDERS_GENERATOR_VERSION = "sizing-borders-v1";
export const BORDER_ROLES = [
  { id: "border-size-01", label: "Control borders" },
  { id: "border-size-02", label: "Card borders" },
  { id: "border-size-03", label: "Panel borders" },
] as const;
export const BORDER_FIXED_TOKENS = [
  { name: "none", value: 0, label: "None · 0px" },
  { name: "1px", value: 1, label: "1px" },
  { name: "2px", value: 2, label: "2px" },
] as const;
export const BORDER_STYLES = ["solid", "dashed", "dotted"] as const;
export const BORDER_COLOR_ROLES = [
  { id: "subtle", label: "Subtle border" },
  { id: "text", label: "Text color" },
  { id: "accent", label: "Accent color" },
] as const;
export type BorderRole = typeof BORDER_ROLES[number]["id"];
export interface BordersConfiguration {
  widths: Record<BorderRole, string>;
  style: typeof BORDER_STYLES[number];
  colorRole: typeof BORDER_COLOR_ROLES[number]["id"];
}
export const createBordersConfiguration = (): BordersConfiguration => ({
  widths: { "border-size-01": "1px", "border-size-02": "1px", "border-size-03": "1px" }, style: "solid", colorRole: "subtle",
});
export function readBordersConfiguration(raw: unknown): BordersConfiguration {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid border settings.");
  const values = raw as Record<string, unknown>;
  if (!BORDER_STYLES.includes(values.style as BordersConfiguration["style"]) || !BORDER_COLOR_ROLES.some(role => role.id === values.colorRole)) {
    throw new Error("Choose a supported border style and color role.");
  }
  return { widths: readSizingAliases(values.widths, BORDER_ROLES, "Borders", BORDER_FIXED_TOKENS),
    style: values.style as BordersConfiguration["style"], colorRole: values.colorRole as BordersConfiguration["colorRole"] };
}
export const resolveBorders = (configuration: BordersConfiguration, tokens: readonly { name: string; value: number }[]) => resolveSizingAliases(configuration.widths, BORDER_ROLES, tokens, BORDER_FIXED_TOKENS);
