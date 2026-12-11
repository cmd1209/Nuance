import type { Composition } from "./composition";
import { COLOR_SPECTRUM_VERSION, colorSpectrum } from "./colorSpectrum";

export const DESIGN_BASE_COLOR_ROLES = [
  { id: "background", label: "Background" }, { id: "surface", label: "Surface" },
  { id: "text", label: "Text" }, { id: "muted", label: "Muted text" },
  { id: "border", label: "Border" }, { id: "accent", label: "Accent" }, { id: "onAccent", label: "Text on accent" },
] as const;
export const DESIGN_INTERACTION_COLOR_ROLES = [
  { id: "hover", label: "Hover" }, { id: "active", label: "Pressed" }, { id: "focus", label: "Focus ring" },
] as const;
export const DESIGN_BUTTON_COLOR_ROLES = [
  { id: "actionText", label: "Action text" },
  { id: "secondary", label: "Secondary fill" }, { id: "onSecondary", label: "Secondary text" },
  { id: "secondaryHover", label: "Secondary hover" }, { id: "secondaryActive", label: "Secondary pressed" },
] as const;
export const DESIGN_COLOR_ROLES = [...DESIGN_BASE_COLOR_ROLES, ...DESIGN_INTERACTION_COLOR_ROLES, ...DESIGN_BUTTON_COLOR_ROLES] as const;
export type DesignColorRole = typeof DESIGN_COLOR_ROLES[number]["id"];
export type DesignColorReference = { colorId: string; step: number | "original" } | { fixed: "#000000" | "#FFFFFF" };
export interface DesignColorSettings {
  spectrumVersion: typeof COLOR_SPECTRUM_VERSION;
  roles: Partial<Record<DesignColorRole, DesignColorReference>>;
}
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

export function resolveDesignColor(reference: DesignColorReference | undefined, composition?: Composition): string | undefined {
  if (!reference) return undefined;
  if ("fixed" in reference) return reference.fixed;
  const color = composition?.colors.find(color => color.id === reference.colorId);
  if (!color) return undefined;
  return reference.step === "original" ? color.hex : colorSpectrum(color.hex).shades.find(shade => shade.step === reference.step)?.hex;
}

/** Store references into the snapshotted palette, never mutate its original colors. */
export function readDesignColorSettings(raw: unknown, composition: Composition): DesignColorSettings | undefined {
  if (raw === undefined) return undefined;
  const invalid = () => new Error("Choose available palette colors and shades for every color role.");
  if (!object(raw) || raw.spectrumVersion !== COLOR_SPECTRUM_VERSION || !object(raw.roles)
    || Object.keys(raw).some(key => !["spectrumVersion", "roles"].includes(key))
    || Object.keys(raw.roles).some(key => !DESIGN_COLOR_ROLES.some(role => role.id === key))) throw invalid();
  const roles: DesignColorSettings["roles"] = {};
  for (const { id } of DESIGN_COLOR_ROLES) {
    const value = raw.roles[id];
    if (value === undefined) continue;
    if (!object(value)) throw invalid();
    let reference: DesignColorReference;
    if (Object.keys(value).length === 1 && ["#000000", "#FFFFFF"].includes(String(value.fixed))) reference = { fixed: value.fixed as "#000000" | "#FFFFFF" };
    else if (Object.keys(value).length === 2 && typeof value.colorId === "string" && (value.step === "original" || typeof value.step === "number")) reference = { colorId: value.colorId, step: value.step as number | "original" };
    else throw invalid();
    if (!resolveDesignColor(reference, composition)) throw invalid();
    roles[id] = reference;
  }
  return Object.keys(roles).length ? { spectrumVersion: COLOR_SPECTRUM_VERSION, roles } : undefined;
}

export function designColorSettingsIssue(settings: DesignColorSettings | undefined, composition?: Composition): string {
  if (!settings || !composition) return "";
  try { readDesignColorSettings(settings, composition); return ""; }
  catch { return "Some color mappings are unavailable. Open Color to choose available shades or reset the mappings."; }
}
