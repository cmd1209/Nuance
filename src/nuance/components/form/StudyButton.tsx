import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import type { ButtonSize, ButtonVariant } from "../../domain/buttons";
import { interactionVariables } from "../../domain/designPreview";
import { resolveDesignSystem, type DesignSystemInputs, type ResolvedDesignSystem } from "../../domain/designSystem";
import "./buttons.css";

interface ButtonEnvironment {
  system: ResolvedDesignSystem; size?: ButtonSize; loading?: boolean;
  onInspect?: (variant: ButtonVariant, target: HTMLElement) => void; inspectedVariant?: ButtonVariant | null;
}
const ButtonContext = createContext<ButtonEnvironment>({ system: resolveDesignSystem() });
export function useStudySystem() { return useContext(ButtonContext).system; }
export function StudyButtonProvider({ children, system, size, loading, onInspect, inspectedVariant, ...sources }: DesignSystemInputs & Partial<ButtonEnvironment> & { children: ReactNode }) {
  const parent = useContext(ButtonContext);
  return <ButtonContext.Provider value={{ system: system ?? resolveDesignSystem(sources), size: size ?? parent.size, loading: loading ?? parent.loading,
    onInspect: onInspect ?? parent.onInspect, inspectedVariant: inspectedVariant ?? parent.inspectedVariant }}>{children}</ButtonContext.Provider>;
}

/** Example output only: saved studies never restyle Nuance's own application controls. */
export function StudyButton({ children, variant = "primary", interactive = true, disabled = false, iconOnly = false, label }: {
  children: ReactNode; variant?: ButtonVariant; interactive?: boolean; disabled?: boolean; iconOnly?: boolean; label?: string;
}) {
  const { system, size = "medium", loading = false, onInspect, inspectedVariant } = useContext(ButtonContext);
  if (!system.buttonOptions.variants.includes(variant)) variant = "primary";
  const metrics = system.buttonSizes[size], colors = system.variants[variant];
  const style = {
    ...interactionVariables(system.interactions),
    "--button-height": `${metrics.height}px`, "--button-padding-x": `${metrics.paddingX}px`, "--button-padding-y": `${metrics.paddingY}px`,
    "--button-gap": `${metrics.gap}px`, "--button-font-size": `${metrics.fontSize}px`, "--button-radius": `${system.radii.control}px`,
    "--button-border-width": `${colors.borderWidth}px`, "--button-border-color": colors.borderColor, "--button-border-style": colors.borderStyle,
    "--button-bg": colors.background, "--button-ink": colors.foreground,
    "--button-hover": colors.hover, "--button-active": colors.active, "--button-hover-ink": colors.hoverInk, "--button-active-ink": colors.activeInk,
  } as CSSProperties;
  const className = `study-button study-button--${variant}${iconOnly ? " study-button--icon" : ""}`;
  const content = <>{loading ? <LoaderCircle aria-hidden="true" className="study-button__spinner" /> : null}<span className={loading ? "study-button__content is-loading" : "study-button__content"}>{children}</span></>;
  if (interactive && onInspect) return <span role="button" tabIndex={0} aria-label={`Inspect ${variant} button`} className={className} style={style}
    data-inspectable="true" data-selected={inspectedVariant === variant} data-disabled={disabled || undefined} aria-busy={loading || undefined}
    onClick={event => onInspect(variant, event.currentTarget)} onKeyDown={event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onInspect(variant, event.currentTarget); }
    }}>{content}</span>;
  return interactive ? <button type="button" className={className} style={style} disabled={disabled || loading} aria-busy={loading || undefined} aria-label={label}>{content}</button>
    : <span className={className} style={style}>{content}</span>;
}
