import { resolveAlignment, type AlignmentConfiguration } from "./alignment";
import { resolveGradient, type GradientsConfiguration } from "./gradients";
import type { ResolvedSurface } from "./surfaces";
import { resolveLayoutSpacing, type GridsConfiguration, type ContainersConfiguration } from "./layoutSchemes";
import { densitySpacing, type DesignDensity } from "./density";
import type { Composition } from "./composition";
import { BUTTON_VARIANTS, buttonOptions, createButtonsConfiguration, resolveButtons, type ButtonVariant } from "./buttons";
import { createInteractionConfiguration } from "./interactions";
import { resolveDesignColor, type DesignColorSettings } from "./designColors";
import { spacingForSizing, type BordersStudy, type ButtonsStudy, type InteractionStudy, type RadiiStudy, type SizingStudy, type SpacingStudy } from "./formStudies";
import { mix, previewBorders, previewColors, previewInteractions, previewRadii, previewSizing, readableOn } from "./designPreview";
import { createSurfacesConfiguration, resolveSurfaces, type SurfaceVariant, type SurfacesConfiguration } from "./surfaces";

export interface DesignSystemInputs {
  alignment?: { values: AlignmentConfiguration };
  gradients?: { values: GradientsConfiguration };
  density?: DesignDensity;
  grids?: { values: GridsConfiguration }; containers?: { values: ContainersConfiguration };
  composition?: Composition; colorSettings?: DesignColorSettings; sizing?: SizingStudy; spacing?: SpacingStudy;
  radii?: RadiiStudy; borders?: BordersStudy; buttons?: Pick<ButtonsStudy, "values">; interactions?: InteractionStudy;
  surfaces?: { values: SurfacesConfiguration };
}

/** Resolve source documents once. The canvas, inspector, Form sample and saved thumbnails share this output. */
export function resolveDesignSystem(input: DesignSystemInputs = {}) {
  const { composition, colorSettings, sizing } = input;
  const spacingSource = spacingForSizing(sizing, input.spacing);
  const colors = previewColors(composition, colorSettings);
  const alignment = input.alignment ? resolveAlignment(input.alignment.values) : undefined;
  const gradient = input.gradients ? resolveGradient(input.gradients.values, colors.colors) : undefined;
  const surfaceConfiguration = input.surfaces?.values ?? createSurfacesConfiguration();
  const surfaces = resolveSurfaces(colors, surfaceConfiguration);
  const borders = previewBorders(composition, sizing, input.borders, colorSettings);
  const radii = previewRadii(sizing, input.radii);
  const controlSpacing = previewSizing(sizing, spacingSource);
  const layout = densitySpacing(input.density ?? "comfortable", controlSpacing, sizing?.resolvedTokens, spacingSource?.values);
  const spacing = layout.values;
  const grid = input.grids ? { ...input.grids.values, gap: resolveLayoutSpacing(input.grids.values.gutter, sizing?.resolvedTokens ?? [], spacing) ?? spacing.layout } : undefined;
  const container = input.containers ? { ...input.containers.values, inset: resolveLayoutSpacing(input.containers.values.padding, sizing?.resolvedTokens ?? [], spacing) ?? spacing.section } : undefined;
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
  return { alignment, gradient, grid, container, colors, spacing, controlSpacing, spacingSource, layoutSpacingReferences: layout.references, radii, borders, interactions, behavior, buttonSizes, buttonOptions: buttonOptions(configuration), variants, surfaces, surfaceConfiguration, missingButtonTokens: resolvedButtons.missing };
}
export type ResolvedDesignSystem = ReturnType<typeof resolveDesignSystem>;

/** Transparent actions follow their enclosing surface without changing shared brand fills. */
export function scopeDesignSurface(system: ResolvedDesignSystem, selected: SurfaceVariant, override?: ResolvedSurface): ResolvedDesignSystem {
  const surface = override ?? system.surfaces[selected];
  const variants = { ...system.variants };
  for (const key of ["outline", "ghost", "link"] as const) {
    const text = override ? surface.text : readableOn(surface.background, variants[key].foreground);
    variants[key] = { ...variants[key], foreground: text, hoverInk: text, activeInk: text, borderColor: surface.border,
      hover: mix(surface.background, text, system.behavior.hoverStrength / 100), active: mix(surface.background, text, system.behavior.activeStrength / 100) };
  }
  return { ...system, variants, interactions: { ...system.interactions, focus: override ? surface.text : readableOn(surface.background, system.interactions.focus) } };
}
