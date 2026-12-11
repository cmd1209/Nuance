import type { Composition } from "./composition";
import { BUTTON_VARIANTS, buttonOptions, createButtonsConfiguration, resolveButtons, type ButtonVariant } from "./buttons";
import { createInteractionConfiguration } from "./interactions";
import { resolveDesignColor, type DesignColorSettings } from "./designColors";
import { spacingForSizing, type BordersStudy, type ButtonsStudy, type InteractionStudy, type RadiiStudy, type SizingStudy, type SpacingStudy } from "./formStudies";
import { mix, previewBorders, previewColors, previewInteractions, previewRadii, previewSizing, readableOn } from "./designPreview";

export interface DesignSystemInputs {
  composition?: Composition; colorSettings?: DesignColorSettings; sizing?: SizingStudy; spacing?: SpacingStudy;
  radii?: RadiiStudy; borders?: BordersStudy; buttons?: Pick<ButtonsStudy, "values">; interactions?: InteractionStudy;
}

/** Resolve source documents once. The canvas, inspector, Form sample and saved thumbnails share this output. */
export function resolveDesignSystem(input: DesignSystemInputs = {}) {
  const { composition, colorSettings, sizing } = input;
  const spacingSource = spacingForSizing(sizing, input.spacing);
  const colors = previewColors(composition, colorSettings);
  const borders = previewBorders(composition, sizing, input.borders, colorSettings);
  const radii = previewRadii(sizing, input.radii);
  const spacing = previewSizing(sizing, spacingSource);
  const configuration = input.buttons?.values ?? createButtonsConfiguration();
  const resolvedButtons = resolveButtons(configuration, sizing?.resolvedTokens ?? [], spacingSource?.values);
  const buttonSizes = resolvedButtons.values ?? resolveButtons(createButtonsConfiguration(), []).values!;
  const behavior = input.buttons?.values.states ?? input.interactions?.values ?? createInteractionConfiguration();
  const interactions = previewInteractions(composition, colorSettings, behavior);
  const secondary = resolveDesignColor(colorSettings?.roles.secondary, composition) ?? colors.surface;
  const onSecondary = resolveDesignColor(colorSettings?.roles.onSecondary, composition) ?? colors.ink;
  const variants = Object.fromEntries(BUTTON_VARIANTS.map(variant => {
    const primary = variant === "primary", filled = primary || variant === "secondary";
    const background = primary ? colors.accent : variant === "secondary" ? secondary : "transparent";
    const foreground = primary ? colors.accentInk : variant === "secondary" ? onSecondary : resolveDesignColor(colorSettings?.roles.actionText, composition) ?? colors.ink;
    const base = filled ? background : colors.background;
    const tone = readableOn(base) === "#FFFFFF" ? "#000000" : "#FFFFFF";
    const mappedHover = primary ? resolveDesignColor(colorSettings?.roles.hover, composition)
      : variant === "secondary" ? resolveDesignColor(colorSettings?.roles.secondaryHover, composition) : undefined;
    const mappedActive = primary ? resolveDesignColor(colorSettings?.roles.active, composition)
      : variant === "secondary" ? resolveDesignColor(colorSettings?.roles.secondaryActive, composition) : undefined;
    return [variant, {
      background, foreground,
      hover: mappedHover ?? (primary ? interactions.hover : mix(base, filled ? tone : foreground, behavior.hoverStrength / 100)),
      active: mappedActive ?? (primary ? interactions.active : mix(base, filled ? tone : foreground, behavior.activeStrength / 100)),
      hoverInk: foreground, activeInk: foreground,
      borderWidth: variant === "outline" ? input.borders ? borders.control : 1 : 0,
      borderColor: borders.color, borderStyle: borders.style,
    }];
  })) as Record<ButtonVariant, { background: string; foreground: string; hover: string; active: string; hoverInk: string; activeInk: string; borderWidth: number; borderColor: string; borderStyle: string }>;
  return { colors, spacing, spacingSource, radii, borders, interactions, behavior, buttonSizes, buttonOptions: buttonOptions(configuration), variants, missingButtonTokens: resolvedButtons.missing };
}
export type ResolvedDesignSystem = ReturnType<typeof resolveDesignSystem>;
