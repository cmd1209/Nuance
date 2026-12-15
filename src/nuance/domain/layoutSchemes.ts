import { SPACING_ROLES, type SpacingRole } from "./spacing";

export const GRIDS_GENERATOR_VERSION = "grids-v1";
export const CONTAINERS_GENERATOR_VERSION = "containers-v1";
export const GRID_BREAKPOINTS = { tablet: 800, mobile: 480 } as const;
export const CONTAINER_WIDTHS = [640, 960, 1120, 1280, 1440] as const;
export interface GridsConfiguration { columns: number; tabletColumns: number; mobileColumns: number; gutter: string }
export interface ContainersConfiguration { mode: "contained" | "fluid"; maxWidth: number; alignment: "center" | "start"; padding: string }
export const createGridsConfiguration = (): GridsConfiguration => ({ columns: 3, tabletColumns: 2, mobileColumns: 1, gutter: "gap-size-03" });
export const createContainersConfiguration = (): ContainersConfiguration => ({ mode: "contained", maxWidth: 1120, alignment: "center", padding: "padding-section" });
const object = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === "object" && !Array.isArray(raw);
const spacingReference = (raw: unknown): raw is string => typeof raw === "string" && (/^size-([0-9]|1[0-2])$/.test(raw) || SPACING_ROLES.some(role => role.id === raw));
export function readGridsConfiguration(raw: unknown): GridsConfiguration {
  if (!object(raw) || ![1, 2, 3, 4].includes(raw.columns as number) || ![1, 2, 3].includes(raw.tabletColumns as number)
    || ![1, 2].includes(raw.mobileColumns as number) || (raw.mobileColumns as number) > (raw.tabletColumns as number)
    || (raw.tabletColumns as number) > (raw.columns as number) || !spacingReference(raw.gutter)) throw new Error("Choose valid responsive grid columns and a spacing token for the gutter.");
  return { columns: raw.columns as number, tabletColumns: raw.tabletColumns as number, mobileColumns: raw.mobileColumns as number, gutter: raw.gutter };
}
export function readContainersConfiguration(raw: unknown): ContainersConfiguration {
  if (!object(raw) || !["contained", "fluid"].includes(String(raw.mode)) || !(CONTAINER_WIDTHS as readonly number[]).includes(raw.maxWidth as number)
    || !["center", "start"].includes(String(raw.alignment)) || !spacingReference(raw.padding)) throw new Error("Choose a valid container width, alignment and padding token.");
  return { mode: raw.mode as ContainersConfiguration["mode"], maxWidth: raw.maxWidth as number, alignment: raw.alignment as ContainersConfiguration["alignment"], padding: raw.padding };
}
export function missingLayoutTokens(reference: string, tokens: readonly { name: string; value: number }[]) {
  return reference.startsWith("size-") && !tokens.some(token => token.name === reference) ? [reference] : [];
}
/** Spacing roles follow density; explicit sizing references keep their exact scale values. */
export function resolveLayoutSpacing(reference: string, tokens: readonly { name: string; value: number }[], spacing: { small: number; gap: number; layout: number; padding: number; section: number }) {
  const roles: Record<SpacingRole, number> = { "gap-size-01": spacing.small, "gap-size-02": spacing.gap, "gap-size-03": spacing.layout, "padding-card": spacing.padding, "padding-section": spacing.section };
  return reference.startsWith("size-") ? tokens.find(token => token.name === reference)?.value : roles[reference as SpacingRole];
}
