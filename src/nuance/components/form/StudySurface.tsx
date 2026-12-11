import type { CSSProperties, HTMLAttributes } from "react";
import { interactionVariables, mix } from "../../domain/designPreview";
import { scopeDesignSurface } from "../../domain/designSystem";
import type { SurfaceSlot, SurfaceVariant } from "../../domain/surfaces";
import { StudyButtonProvider, useStudySystem } from "./StudyButton";
import "./surfaces.css";

export function StudySurface({ as: Element = "div", slot, variant, children, className = "", style, ...props }: HTMLAttributes<HTMLElement> & {
  as?: "div" | "section" | "header" | "footer" | "article"; slot: SurfaceSlot; variant?: SurfaceVariant;
}) {
  const system = useStudySystem();
  const selected = variant ?? system.surfaceConfiguration.assignments[slot];
  const surface = system.surfaces[selected];
  const scoped = scopeDesignSurface(system, selected);
  const variables = { ...interactionVariables(scoped.interactions),
    "--preview-bg": surface.background, "--preview-ink": surface.text, "--preview-muted": surface.muted, "--preview-border": surface.border,
    "--preview-surface": mix(surface.background, surface.text, 0.035), "--surface-heading": surface.heading, ...style } as CSSProperties;
  return <StudyButtonProvider system={scoped}><Element {...props} className={`study-surface ${className}`} data-surface={selected} data-surface-slot={slot} style={variables}>
    {children}
  </Element></StudyButtonProvider>;
}
