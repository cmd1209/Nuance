import { SOURCE_LIBRARY_LIMITS } from "./categories";

export const MAX_SAVED_FORM_CONFIGURATIONS = SOURCE_LIBRARY_LIMITS.form;

export const FORM_GROUPS = [
  {
    id: "rhythm", title: "Rhythm & Structure",
    subtitle: "Spacing, sizing, grids, containers, aspect ratios, density, alignment.",
    description: "Defines how interfaces are arranged and how much room elements occupy.",
    settings: ["sizing", "grids", "containers", "aspect-ratios", "density", "alignment"],
  },
  {
    id: "shape", title: "Shape & Edges",
    subtitle: "Radii, borders, strokes, dividers, shape language, iconography.",
    description: "Defines how elements are physically outlined and constructed.",
    settings: ["radii", "borders", "strokes", "dividers", "shape-language", "iconography"],
  },
  {
    id: "surfaces", title: "Surfaces & Depth",
    subtitle: "Shadows, elevation, opacity, blur, surface treatment, gradients.",
    description: "Defines how elements separate from their background and from one another.",
    settings: ["shadows", "elevation", "opacity", "blur", "surface-treatment", "gradients"],
  },
  {
    id: "behavior", title: "Controls & Behavior",
    subtitle: "Buttons, inputs, selections, motion, easing, transition durations.",
    description: "Defines how the interface responds and changes over time.",
    settings: ["buttons", "inputs", "selections", "motion", "easing", "transition-durations", "interaction-states"],
  },
] as const;

export type FormSettingId = typeof FORM_GROUPS[number]["settings"][number] | "spacing";
export const FORM_SETTING_LABELS: Record<FormSettingId, string> = {
  alignment: "Alignment", iconography: "Iconography", gradients: "Gradients", inputs: "Inputs", selections: "Selections",
  buttons: "Buttons", sizing: "Size & Space", spacing: "Spacing", grids: "Grids", containers: "Containers",
  "aspect-ratios": "Aspect ratios", density: "Density", radii: "Radii", borders: "Borders",
  strokes: "Strokes", dividers: "Dividers", "shape-language": "Shape language",
  shadows: "Shadows", elevation: "Elevation", opacity: "Opacity", blur: "Blur",
  "surface-treatment": "Surface treatment", motion: "Motion", easing: "Easing",
  "transition-durations": "Transition durations", "interaction-states": "Interaction states",
};
export const INITIAL_FORM_SETTINGS: readonly FormSettingId[] = ["sizing", "grids", "containers", "density", "radii", "borders", "shadows", "buttons", "surface-treatment", "gradients", "alignment"];

/** Editors will supply their own configuration values when implemented. */
export interface SavedFormConfiguration<T = unknown> {
  id: string;
  setting: FormSettingId;
  name: string;
  values: T;
}

export function canSaveFormConfiguration(saved: readonly SavedFormConfiguration[], item: SavedFormConfiguration): boolean {
  return saved.some(existing => existing.id === item.id && existing.setting === item.setting)
    || saved.filter(existing => existing.setting === item.setting).length < MAX_SAVED_FORM_CONFIGURATIONS;
}
