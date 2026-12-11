import { SPACING_ROLES, resolveSpacing, type SpacingConfiguration, type SpacingRole } from "./spacing";
import { readInteractionConfiguration, type InteractionConfiguration } from "./interactions";
export const BUTTONS_GENERATOR_VERSION = "buttons-v2";
export const BUTTON_SIZES = ["small", "medium", "large"] as const;
export type ButtonSize = typeof BUTTON_SIZES[number];
export const BUTTON_VARIANTS = ["primary", "secondary", "outline", "ghost", "link"] as const;
export type ButtonVariant = typeof BUTTON_VARIANTS[number];
export const BUTTON_ICONS = ["none", "leading", "trailing", "only"] as const;
export type ButtonIcon = typeof BUTTON_ICONS[number];
export interface ButtonOptions { sizes: ButtonSize[]; variants: ButtonVariant[]; icons: ButtonIcon[] }
export function buttonOptions(configuration: ButtonsConfiguration): ButtonOptions {
  return configuration.options ?? { sizes: [...BUTTON_SIZES], variants: [...BUTTON_VARIANTS], icons: [...BUTTON_ICONS] };
}
export const BUTTON_METRICS = [
  { id: "height", label: "Minimum height" },
  { id: "paddingX", label: "Horizontal padding" },
  { id: "paddingY", label: "Vertical padding" },
  { id: "gap", label: "Icon gap" },
  { id: "fontSize", label: "Label size" },
] as const;
export type ButtonMetric = typeof BUTTON_METRICS[number]["id"];
export type ButtonDimensions = Record<ButtonMetric, string>;
export interface ButtonsConfiguration { sizes: Record<ButtonSize, ButtonDimensions>; spacing?: true; options?: ButtonOptions; states?: InteractionConfiguration }
export const BUTTON_SPACING: Record<ButtonSize, Record<"paddingX" | "paddingY" | "gap", SpacingRole>> = {
  small: { paddingX: "gap-size-02", paddingY: "gap-size-01", gap: "gap-size-01" },
  medium: { paddingX: "padding-card", paddingY: "gap-size-02", gap: "gap-size-01" },
  large: { paddingX: "padding-section", paddingY: "gap-size-02", gap: "gap-size-02" },
};
export const isButtonSpacingMetric = (metric: ButtonMetric): metric is "paddingX" | "paddingY" | "gap" => ["paddingX", "paddingY", "gap"].includes(metric);
export const isSpacingReference = (reference: string): reference is SpacingRole => SPACING_ROLES.some(role => role.id === reference);

/** Expand the old family-wide link into independent references before editing any field. */
export function buttonReferences(configuration: ButtonsConfiguration): ButtonsConfiguration {
  const sizes = structuredClone(configuration.sizes);
  if (configuration.spacing) for (const size of BUTTON_SIZES) Object.assign(sizes[size], BUTTON_SPACING[size]);
  return { sizes, ...(configuration.options ? { options: structuredClone(configuration.options) } : {}),
    ...(configuration.states ? { states: structuredClone(configuration.states) } : {}) };
}

/** New button families start on the selected scale; existing saved families are never snapped implicitly. */
export function tokenButtonConfiguration(configuration: ButtonsConfiguration, tokens: readonly { name: string; value: number }[]): ButtonsConfiguration {
  const result = buttonReferences({ ...configuration, spacing: true });
  for (const size of BUTTON_SIZES) for (const metric of ["height", "fontSize"] as const) {
    const reference = configuration.sizes[size][metric];
    const target = pixels(reference) ?? tokens.find(token => token.name === reference)?.value ?? (metric === "height" ? 44 : 14);
    const candidates = tokens.filter(token => metric !== "fontSize" || token.value > 0);
    const nearest = [...candidates].sort((a, b) => Math.abs(a.value - target) - Math.abs(b.value - target) || b.value - a.value)[0];
    if (nearest) result.sizes[size][metric] = nearest.name;
  }
  return result;
}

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
  if (Object.keys(data).some(key => !["sizes", "spacing", "options", "states"].includes(key)) || data.spacing !== undefined && data.spacing !== true || !data.sizes || typeof data.sizes !== "object" || Array.isArray(data.sizes)) return invalid();
  const sizes = data.sizes as Record<string, unknown>;
  if (Object.keys(sizes).length !== BUTTON_SIZES.length) return invalid();
  const result = createButtonsConfiguration();
  for (const size of BUTTON_SIZES) {
    const fields = sizes[size];
    if (!fields || typeof fields !== "object" || Array.isArray(fields) || Object.keys(fields).length !== BUTTON_METRICS.length) return invalid();
    for (const { id } of BUTTON_METRICS) {
      const value = (fields as Record<string, unknown>)[id];
      if (typeof value !== "string" || (!/^size-([0-9]|1[0-2])$/.test(value) && pixels(value) === undefined && !(isButtonSpacingMetric(id) && isSpacingReference(value)))
        || (id === "fontSize" && pixels(value) === 0)) return invalid();
      result.sizes[size][id] = value;
    }
  }
  if (data.spacing === true) result.spacing = true;
  if (data.states !== undefined) result.states = readInteractionConfiguration(data.states);
  if (data.options !== undefined) {
    if (!data.options || typeof data.options !== "object" || Array.isArray(data.options)) return invalid();
    const options = data.options as Record<string, unknown>;
    if (Object.keys(options).length !== 3) return invalid();
    for (const [key, choices] of [["sizes", BUTTON_SIZES], ["variants", BUTTON_VARIANTS], ["icons", BUTTON_ICONS]] as const) {
      const selected = options[key];
      if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length || selected.some(value => !(choices as readonly unknown[]).includes(value))) return invalid();
    }
    if (!(options.sizes as string[]).includes("medium") || !(options.variants as string[]).includes("primary") || !(options.icons as string[]).includes("none")) return invalid();
    result.options = structuredClone(options) as unknown as ButtonOptions;
  }
  return result;
}
/** Fixed values need no scale; selected tokens resolve exactly against the design's sizing study. */
export function resolveButtons(configuration: ButtonsConfiguration, tokens: readonly { name: string; value: number }[], spacing?: SpacingConfiguration) {
  const missing = new Set<string>();
  const activeSizes = buttonOptions(configuration).sizes;
  const linked = configuration.spacing || activeSizes.some(size => BUTTON_METRICS.some(({ id }) => isSpacingReference(configuration.sizes[size][id])));
  const inherited = linked && spacing ? resolveSpacing(spacing, tokens) : null;
  if (linked) {
    if (!spacing) missing.add("Spacing");
    inherited?.missing.forEach(reference => missing.add(reference));
  }
  const sizes = Object.fromEntries(BUTTON_SIZES.map(size => [size, Object.fromEntries(BUTTON_METRICS.map(({ id }) => {
    const activeSize = activeSizes.includes(size) ? size : "medium";
    const stored = configuration.sizes[activeSize][id];
    const role = configuration.spacing && isButtonSpacingMetric(id) ? BUTTON_SPACING[activeSize][id] : isSpacingReference(stored) ? stored : undefined;
    const reference = role ? spacing?.[role] ?? role : stored;
    const value = role ? inherited?.values?.[role] : pixels(reference) ?? tokens.find(token => token.name === reference)?.value;
    if (value === undefined || id === "fontSize" && value <= 0) missing.add(reference);
    return [id, value];
  }))])) as Record<ButtonSize, Record<ButtonMetric, number>>;
  return { missing: [...missing], values: missing.size ? null : sizes };
}
