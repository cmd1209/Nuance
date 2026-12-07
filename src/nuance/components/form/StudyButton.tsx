import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { createButtonsConfiguration, resolveButtons, type ButtonSize, type ButtonVariant } from "../../domain/buttons";
import { createInteractionConfiguration } from "../../domain/interactions";
import { interactionVariables, mix, previewBorders, previewColors, previewInteractions, previewRadii, readableOn } from "../../domain/designPreview";
import { resolveDesignColor, type DesignColorSettings } from "../../domain/designColors";
import type { Composition } from "../../domain/composition";
import type { ButtonsStudy, SpacingStudy, SizingStudy, RadiiStudy, BordersStudy, InteractionStudy } from "../../domain/formStudies";
import "./buttons.css";

interface ButtonEnvironment {
  buttons?: Pick<ButtonsStudy, "values">; sizing?: SizingStudy; spacing?: SpacingStudy; radii?: RadiiStudy; borders?: BordersStudy;
  interactions?: InteractionStudy; composition?: Composition; colorSettings?: DesignColorSettings;
  size?: ButtonSize; loading?: boolean;
}
const ButtonContext = createContext<ButtonEnvironment>({});
export function StudyButtonProvider({ children, ...value }: ButtonEnvironment & { children: ReactNode }) {
  return <ButtonContext.Provider value={value}>{children}</ButtonContext.Provider>;
}

/** Example output only: saved studies never restyle Nuance's own application controls. */
export function StudyButton({ children, variant = "primary", interactive = true, disabled = false, iconOnly = false, label }: {
  children: ReactNode; variant?: ButtonVariant; interactive?: boolean; disabled?: boolean; iconOnly?: boolean; label?: string;
}) {
  const environment = useContext(ButtonContext);
  const { buttons, sizing, spacing, radii, borders, interactions, composition, colorSettings, size = "medium", loading = false } = environment;
  const dimensions = resolveButtons(buttons?.values ?? createButtonsConfiguration(), sizing?.resolvedTokens ?? [], spacing?.values).values
    ?? resolveButtons(createButtonsConfiguration(), []).values!;
  const metrics = dimensions[size];
  const colors = previewColors(composition, colorSettings);
  const behavior = interactions?.values ?? createInteractionConfiguration();
  const states = previewInteractions(composition, colorSettings, behavior);
  const filled = variant === "primary" || variant === "secondary";
  const background = variant === "primary" ? colors.accent : variant === "secondary" ? colors.surface : "transparent";
  const foreground = variant === "primary" ? colors.accentInk : colors.ink;
  const base = filled ? background : colors.background;
  const tone = readableOn(base) === "#FFFFFF" ? "#000000" : "#FFFFFF";
  const mappedHover = resolveDesignColor(colorSettings?.roles.hover, composition);
  const mappedPressed = resolveDesignColor(colorSettings?.roles.active, composition);
  const hover = mappedHover ?? (variant === "primary" ? states.hover : mix(base, filled ? tone : foreground, behavior.hoverStrength / 100));
  const pressed = mappedPressed ?? (variant === "primary" ? states.active : mix(base, filled ? tone : foreground, behavior.activeStrength / 100));
  const edge = previewBorders(composition, sizing, borders, colorSettings);
  const style = {
    ...interactionVariables(states),
    "--button-height": `${metrics.height}px`, "--button-padding-x": `${metrics.paddingX}px`, "--button-padding-y": `${metrics.paddingY}px`,
    "--button-gap": `${metrics.gap}px`, "--button-font-size": `${metrics.fontSize}px`,
    "--button-radius": `${previewRadii(sizing, radii).control}px`,
    "--button-border-width": `${variant === "outline" ? borders ? edge.control : 1 : 0}px`,
    "--button-border-color": edge.color, "--button-border-style": edge.style,
    "--button-bg": background, "--button-ink": foreground,
    "--button-hover": hover, "--button-active": pressed,
    "--button-hover-ink": mappedHover ? colors.accentInk : foreground, "--button-active-ink": mappedPressed ? colors.accentInk : foreground,
  } as CSSProperties;
  const className = `study-button study-button--${variant}${iconOnly ? " study-button--icon" : ""}`;
  const content = <>{loading ? <LoaderCircle aria-hidden="true" className="study-button__spinner" /> : null}<span className={loading ? "study-button__content is-loading" : "study-button__content"}>{children}</span></>;
  return interactive ? <button type="button" className={className} style={style} disabled={disabled || loading} aria-busy={loading || undefined} aria-label={label}>{content}</button>
    : <span className={className} style={style}>{content}</span>;
}
