import { mix, readableOn, type previewColors } from "./designPreview";

export const SURFACES_GENERATOR_VERSION = "surfaces-v1";
export const SURFACE_VARIANTS = ["base", "subtle", "raised", "accent", "inverse"] as const;
export type SurfaceVariant = typeof SURFACE_VARIANTS[number];
export const SURFACE_SLOTS = [
  { id: "header", label: "Header" }, { id: "hero", label: "Hero" }, { id: "work", label: "Selected work" },
  { id: "cards", label: "Project cards" }, { id: "studio", label: "Studio & services" },
  { id: "contact", label: "Contact section" }, { id: "footer", label: "Footer" },
] as const;
export type SurfaceSlot = typeof SURFACE_SLOTS[number]["id"];
export const SURFACE_CONTROLS = [
  { key: "subtleStrength", label: "Subtle tint", min: 1, max: 20 },
  { key: "raisedStrength", label: "Raised lift", min: 1, max: 20 },
  { key: "borderStrength", label: "Border contrast", min: 5, max: 40 },
] as const;
export interface SurfacesConfiguration {
  subtleStrength: number; raisedStrength: number; borderStrength: number;
  assignments: Record<SurfaceSlot, SurfaceVariant>;
}
export const createSurfacesConfiguration = (): SurfacesConfiguration => ({
  subtleStrength: 6, raisedStrength: 8, borderStrength: 18,
  assignments: { header: "base", hero: "base", work: "base", cards: "raised", studio: "subtle", contact: "inverse", footer: "inverse" },
});

export function readSurfacesConfiguration(raw: unknown): SurfacesConfiguration {
  const invalid = () => { throw new Error("Choose supported surface variants and whole percentages within the allowed range."); };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return invalid();
  const value = raw as Record<string, unknown>;
  if (Object.keys(value).length !== 4 || SURFACE_CONTROLS.some(control => {
    const number = value[control.key];
    return typeof number !== "number" || !Number.isInteger(number) || number < control.min || number > control.max;
  }) || !value.assignments || typeof value.assignments !== "object" || Array.isArray(value.assignments)) return invalid();
  const assignments = value.assignments as Record<string, unknown>;
  if (Object.keys(assignments).length !== SURFACE_SLOTS.length || SURFACE_SLOTS.some(slot => !SURFACE_VARIANTS.includes(assignments[slot.id] as SurfaceVariant))) return invalid();
  return { subtleStrength: value.subtleStrength as number, raisedStrength: value.raisedStrength as number, borderStrength: value.borderStrength as number,
    assignments: Object.fromEntries(SURFACE_SLOTS.map(slot => [slot.id, assignments[slot.id]])) as SurfacesConfiguration["assignments"] };
}

export interface ResolvedSurface { background: string; heading: string; text: string; muted: string; border: string }
export function resolveSurfaces(colors: ReturnType<typeof previewColors>, configuration = createSurfacesConfiguration()): Record<SurfaceVariant, ResolvedSurface> {
  const backgrounds = {
    base: colors.background, subtle: mix(colors.background, colors.ink, configuration.subtleStrength / 100),
    raised: mix(colors.background, "#FFFFFF", configuration.raisedStrength / 100), accent: colors.accent, inverse: colors.ink,
  };
  return Object.fromEntries(SURFACE_VARIANTS.map(variant => {
    const background = backgrounds[variant];
    const preferred = variant === "accent" ? colors.accentInk : variant === "inverse" ? colors.background : colors.ink;
    const text = readableOn(background, preferred);
    return [variant, { background, text, heading: text, muted: readableOn(background, mix(text, background, 0.22)),
      border: mix(background, text, configuration.borderStrength / 100) }];
  })) as Record<SurfaceVariant, ResolvedSurface>;
}
