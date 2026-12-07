export const INTERACTIONS_GENERATOR_VERSION = "interaction-states-v1";
export const INTERACTION_STATES = [
  { id: "default", label: "Default" }, { id: "hover", label: "Hover" }, { id: "focus", label: "Focus" },
  { id: "active", label: "Pressed" }, { id: "disabled", label: "Disabled" },
] as const;
export type InteractionState = typeof INTERACTION_STATES[number]["id"];
export const INTERACTION_CONTROLS = [
  { key: "hoverStrength", label: "Hover", min: 0, max: 40, unit: "%" },
  { key: "activeStrength", label: "Pressed", min: 0, max: 40, unit: "%" },
  { key: "focusWidth", label: "Focus width", min: 1, max: 8, unit: "px" },
  { key: "focusOffset", label: "Focus offset", min: 0, max: 8, unit: "px" },
  { key: "disabledOpacity", label: "Disabled opacity", min: 10, max: 80, unit: "%" },
] as const;
export interface InteractionConfiguration { hoverStrength: number; activeStrength: number; focusWidth: number; focusOffset: number; disabledOpacity: number }
export const createInteractionConfiguration = (): InteractionConfiguration => ({ hoverStrength: 8, activeStrength: 12, focusWidth: 2, focusOffset: 2, disabledOpacity: 40 });
export function readInteractionConfiguration(raw: unknown): InteractionConfiguration {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid interaction settings.");
  const value = raw as Record<string, unknown>;
  if (Object.keys(value).length !== INTERACTION_CONTROLS.length || INTERACTION_CONTROLS.some(control => {
    const entry = value[control.key];
    return typeof entry !== "number" || !Number.isInteger(entry) || entry < control.min || entry > control.max;
  })) throw new Error("Use supported interaction strengths, focus dimensions and disabled opacity.");
  return Object.fromEntries(INTERACTION_CONTROLS.map(control => [control.key, value[control.key]])) as unknown as InteractionConfiguration;
}
