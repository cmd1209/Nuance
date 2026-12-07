import { resolveSpacing, type SpacingConfiguration, type SpacingRole } from "./spacing";
export const BUTTONS_GENERATOR_VERSION = "buttons-v1";
export const BUTTON_SIZES = ["small", "medium", "large"] as const;
export type ButtonSize = typeof BUTTON_SIZES[number];
export const BUTTON_VARIANTS = ["primary", "secondary", "outline", "ghost", "link"] as const;
export type ButtonVariant = typeof BUTTON_VARIANTS[number];
export const BUTTON_METRICS = [
  { id: "height", label: "Minimum height" },
  { id: "paddingX", label: "Horizontal padding" },
  { id: "paddingY", label: "Vertical padding" },
  { id: "gap", label: "Icon gap" },
  { id: "fontSize", label: "Label size" },
] as const;
export type ButtonMetric = typeof BUTTON_METRICS[number]["id"];
export type ButtonDimensions = Record<ButtonMetric, string>;
export interface ButtonsConfiguration { sizes: Record<ButtonSize, ButtonDimensions>; spacing?: true }
export const BUTTON_SPACING: Record<ButtonSize, Record<"paddingX" | "paddingY" | "gap", SpacingRole>> = {
  small: { paddingX: "gap-size-02", paddingY: "gap-size-01", gap: "gap-size-01" },
  medium: { paddingX: "padding-card", paddingY: "gap-size-02", gap: "gap-size-01" },
  large: { paddingX: "padding-section", paddingY: "gap-size-02", gap: "gap-size-02" },
};
const pixels = (value: string) => {
  const number = /^(0|[1-9]\d{0,3})px$/.test(value) ? Number(value.slice(0, -2)) : undefined;
  return number !== undefined && number <= 4096 ? number : undefined;
};
export function createButtonsConfiguration(): ButtonsConfiguration {
  const dimensions = (height: number, paddingX: number, paddingY: number, gap: number, fontSize: number): ButtonDimensions =>
    ({ height: `${height}px`, paddingX: `${paddingX}px`, paddingY: `${paddingY}px`, gap: `${gap}px`, fontSize: `${fontSize}px` });
  return { sizes: { small: dimensions(36, 12, 6, 6, 12), medium: dimensions(44, 16, 10, 8, 14), large: dimensions(52, 24, 12, 10, 16) } };
}
export function readButtonsConfiguration(raw: unknown): ButtonsConfiguration {
  const invalid = () => { throw new Error("This button family contains invalid size mappings."); };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return invalid();
  const data = raw as Record<string, unknown>;
  if (Object.keys(data).some(key => key !== "sizes" && key !== "spacing") || data.spacing !== undefined && data.spacing !== true || !data.sizes || typeof data.sizes !== "object" || Array.isArray(data.sizes)) return invalid();
  const sizes = data.sizes as Record<string, unknown>;
  if (Object.keys(sizes).length !== BUTTON_SIZES.length) return invalid();
  const result = createButtonsConfiguration();
  for (const size of BUTTON_SIZES) {
    const fields = sizes[size];
    if (!fields || typeof fields !== "object" || Array.isArray(fields) || Object.keys(fields).length !== BUTTON_METRICS.length) return invalid();
    for (const { id } of BUTTON_METRICS) {
      const value = (fields as Record<string, unknown>)[id];
      if (typeof value !== "string" || (!/^size-([0-9]|1[0-2])$/.test(value) && pixels(value) === undefined)
        || (id === "fontSize" && pixels(value) === 0)) return invalid();
      result.sizes[size][id] = value;
    }
  }
  if (data.spacing === true) result.spacing = true;
  return result;
}
/** Fixed values need no scale; selected tokens resolve exactly against the design's sizing study. */
export function resolveButtons(configuration: ButtonsConfiguration, tokens: readonly { name: string; value: number }[], spacing?: SpacingConfiguration) {
  const missing = new Set<string>();
  const inherited = configuration.spacing && spacing ? resolveSpacing(spacing, tokens) : null;
  if (configuration.spacing) {
    if (!spacing) missing.add("Spacing");
    inherited?.missing.forEach(reference => missing.add(reference));
  }
  const sizes = Object.fromEntries(BUTTON_SIZES.map(size => [size, Object.fromEntries(BUTTON_METRICS.map(({ id }) => {
    const role = configuration.spacing && (id === "paddingX" || id === "paddingY" || id === "gap") ? BUTTON_SPACING[size][id] : undefined;
    const reference = role ? spacing?.[role] ?? role : configuration.sizes[size][id];
    const value = role ? inherited?.values?.[role] : pixels(reference) ?? tokens.find(token => token.name === reference)?.value;
    if (value === undefined || id === "fontSize" && value <= 0) missing.add(reference);
    return [id, value];
  }))])) as Record<ButtonSize, Record<ButtonMetric, number>>;
  return { missing: [...missing], values: missing.size ? null : sizes };
}
