import { spacingForSizing } from "./formStudies";
import { createInteractionConfiguration, type InteractionConfiguration } from "./interactions";
import { resolveDesignColor, type DesignColorSettings } from "./designColors";
import type { Composition } from "./composition";
import type { SizingStudy, SpacingStudy, RadiiStudy, BordersStudy } from "./formStudies";

import { resolveBorders } from "./borders";
import { resolveRadii } from "./radii";
import { resolveSpacing } from "./spacing";

const channels = (hex: string) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
const luminance = (hex: string) => channels(hex).map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
export function previewContrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
export function readableOn(background: string, preferred?: string): string {
  if (preferred && previewContrast(background, preferred) >= 4.5) return preferred;
  return previewContrast(background, "#FFFFFF") > previewContrast(background, "#000000") ? "#FFFFFF" : "#000000";
}
export function mix(a: string, b: string, amount: number): string {
  const second = channels(b);
  return "#" + channels(a).map((value, index) => Math.round(value * (1 - amount) + second[index] * amount).toString(16).padStart(2, "0")).join("");
}

/** Initial role assignment; saved palette colors and source documents remain untouched. */
export function previewColors(composition?: Composition, settings?: DesignColorSettings) {
  const colors = composition?.colors.map(color => color.hex) ?? ["#F6F5F2", "#E7E5DF", "#343B36"];
  const sorted = [...colors].sort((a, b) => luminance(b) - luminance(a));
  const mapped = (role: keyof DesignColorSettings["roles"]) => resolveDesignColor(settings?.roles[role], composition);
  const background = mapped("background") ?? sorted[0];
  const ink = mapped("text") ?? readableOn(background, sorted[sorted.length - 1]);
  const surfaceCandidate = mix(background, ink, 0.035);
  const surface = mapped("surface") ?? (previewContrast(surfaceCandidate, ink) >= 4.5 ? surfaceCandidate : background);
  const accent = mapped("accent") ?? [...colors].sort((a, b) => {
    const chroma = (hex: string) => Math.max(...channels(hex)) - Math.min(...channels(hex));
    return chroma(b) - chroma(a) || previewContrast(background, b) - previewContrast(background, a);
  })[0];
  return { background, surface, ink, muted: mapped("muted") ?? readableOn(surface, mix(ink, background, 0.24)), accent, accentInk: mapped("onAccent") ?? readableOn(accent), border: mapped("border") ?? mix(background, ink, 0.18), colors };
}

/** Map the selected resolved scale to bounded example dimensions for a small preview. */
function sizingDefaults(study?: SizingStudy) {
  if (!study) return { gap: 12, padding: 20, section: 28, control: 36 };
  const tokens = study.resolvedTokens.filter(token => token.value > 0);
  const at = (fraction: number, min: number, max: number) => Math.max(min, Math.min(max,
    tokens[Math.min(tokens.length - 1, Math.floor((tokens.length - 1) * fraction))]?.value ?? min));
  return { gap: at(0.3, 6, 20), padding: at(0.45, 12, 32), section: at(0.6, 20, 40), control: at(0.75, 30, 48) };
}

/** Explicit aliases use exact scale values; legacy designs keep their initial spacing. */
export function previewSizing(study?: SizingStudy, spacing?: SpacingStudy) {
  spacing = spacingForSizing(study, spacing);
  const base = sizingDefaults(study);
  const values = spacing && study ? resolveSpacing(spacing.values, study.resolvedTokens).values : null;
  return values ? { small: values["gap-size-01"], gap: values["gap-size-02"], layout: values["gap-size-03"],
    padding: values["padding-card"], section: values["padding-section"], control: base.control }
    : { ...base, small: base.gap / 2, layout: base.gap };
}

/** Browsers handle the natural geometric limit of a corner; stored scale values stay exact. */
export function previewRadii(study?: SizingStudy, radii?: RadiiStudy) {
  const values = radii && study ? resolveRadii(radii.values, study.resolvedTokens).values : null;
  return values ? { control: values["radius-size-01"], card: values["radius-size-02"], panel: values["radius-size-03"] }
    : { control: 5, card: 6, panel: 6 };
}


/** Border colors follow the design palette; fixed widths work without a sizing study. */
export function previewBorders(composition?: Composition, study?: SizingStudy, borders?: BordersStudy, settings?: DesignColorSettings) {
  const colors = previewColors(composition, settings);
  const values = borders ? resolveBorders(borders.values, study?.resolvedTokens ?? []).values : null;
  if (!values || !borders) return { control: 0, card: 1, panel: 1, feature: 0, style: "solid", color: colors.border };
  const color = settings?.roles.border ? colors.border : { subtle: colors.border, text: colors.ink, accent: colors.accent }[borders.values.colorRole];
  return { control: values["border-size-01"], card: values["border-size-02"], panel: values["border-size-03"], feature: values["border-size-02"], style: borders.values.style, color };
}


/** State backgrounds move away from their foreground in lightness; explicit semantic mappings stay exact. */
export function previewInteractions(composition?: Composition, settings?: DesignColorSettings, configuration: InteractionConfiguration = createInteractionConfiguration()) {
  const colors = previewColors(composition, settings);
  const target = luminance(colors.accentInk) > luminance(colors.accent) ? "#000000" : "#FFFFFF";
  return {
    hover: resolveDesignColor(settings?.roles.hover, composition) ?? mix(colors.accent, target, configuration.hoverStrength / 100),
    active: resolveDesignColor(settings?.roles.active, composition) ?? mix(colors.accent, target, configuration.activeStrength / 100),
    focus: resolveDesignColor(settings?.roles.focus, composition) ?? (previewContrast(colors.accent, colors.background) >= 3 && previewContrast(colors.accent, colors.surface) >= 3 ? colors.accent : colors.ink),
    focusWidth: configuration.focusWidth, focusOffset: configuration.focusOffset, disabledOpacity: configuration.disabledOpacity / 100,
  };
}

export function interactionVariables(states: ReturnType<typeof previewInteractions>) {
  return { "--interaction-hover": states.hover, "--interaction-active": states.active, "--interaction-focus": states.focus,
    "--interaction-focus-width": `${states.focusWidth}px`, "--interaction-focus-offset": `${states.focusOffset}px`, "--interaction-disabled-opacity": states.disabledOpacity };
}
