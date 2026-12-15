import { SPACING_ROLES, type SpacingConfiguration } from "./spacing";

export const DENSITY_OPTIONS = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
] as const;
export type DesignDensity = typeof DENSITY_OPTIONS[number]["value"];

export function readDesignDensity(raw: unknown): DesignDensity | undefined {
  if (raw === undefined) return undefined;
  if (!DENSITY_OPTIONS.some(option => option.value === raw)) throw new Error("This design contains unsupported density settings.");
  return raw as DesignDensity;
}

/** Density selects neighboring scale steps without changing the source aliases or control sizes. */
export function densitySpacing(density: DesignDensity, base: { small: number; gap: number; layout: number; padding: number; section: number; control: number },
  tokens: readonly { name: string; value: number }[] = [], aliases?: SpacingConfiguration) {
  const offset = density === "compact" ? -1 : density === "spacious" ? 1 : 0;
  const values = { ...base }, references = aliases ? { ...aliases } : undefined;
  const keys = ["small", "gap", "layout", "padding", "section"] as const;
  if (!offset) return { values, references };
  SPACING_ROLES.forEach(({ id }, index) => {
    const key = keys[index];
    if (!tokens.length) {
      values[key] = Math.round(base[key] * (offset < 0 ? 0.75 : 1.25));
      return;
    }
    const explicit = aliases ? tokens.findIndex(token => token.name === aliases[id]) : -1;
    const closest = explicit >= 0 ? explicit : tokens.reduce((best, token, position) =>
      Math.abs(token.value - base[key]) < Math.abs(tokens[best].value - base[key]) ? position : best, 0);
    const minimum = base[key] > 0 ? Math.max(0, tokens.findIndex(token => token.value > 0)) : 0;
    const token = tokens[Math.max(minimum, Math.min(tokens.length - 1, closest + offset))];
    values[key] = token.value;
    if (references) references[id] = token.name;
  });
  return { values, references };
}


export const DENSITY_GENERATOR_VERSION = "density-v1";
export interface DensityConfiguration { preset: DesignDensity }
export const createDensityConfiguration = (): DensityConfiguration => ({ preset: "comfortable" });
export function readDensityConfiguration(raw: unknown): DensityConfiguration {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("This density scheme could not be read.");
  const preset = readDesignDensity((raw as Record<string, unknown>).preset);
  if (!preset) throw new Error("Choose a density preset.");
  return { preset };
}
