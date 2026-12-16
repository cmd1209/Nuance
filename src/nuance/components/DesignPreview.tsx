import type { AlignmentConfiguration } from "../domain/alignment";
import type { GradientsConfiguration } from "../domain/gradients";
import type { GridsConfiguration, ContainersConfiguration } from "../domain/layoutSchemes";
import type { DesignDensity } from "../domain/density";
import { resolveDesignSystem } from "../domain/designSystem";
import { StudyButton, StudyButtonProvider } from "./form/StudyButton";
import { StudySurface } from "./form/StudySurface";
import { type ButtonVariant, type ButtonSize } from "../domain/buttons";
import { type InteractionState } from "../domain/interactions";
import type { DesignColorSettings } from "../domain/designColors";
import { typographySize, type DesignTypography } from "../domain/designTypography";
import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowUpRight, Layers, Check, Plus } from "lucide-react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { Composition } from "../domain/composition";
import type { SizingStudy, SpacingStudy, RadiiStudy, BordersStudy, ButtonsStudy, InteractionStudy, SurfacesStudy } from "../domain/formStudies";
import { typefaceFamily } from "../domain/typefaces";
import { interactionVariables } from "../domain/designPreview";
import { loadSpecimenFont, type FontLoadStatus } from "../typography/fontLoading";
import { LandingPagePreview } from "./LandingPagePreview";
import "./design-preview.css";
import "./form/interaction-states.css";

import type { DesignTemplate } from "../domain/designs";

function PreviewAction({ interactive, disabled, children, buttons = false }: { interactive: boolean; disabled: boolean; children: ReactNode; buttons?: boolean }) {
  if (buttons) return <StudyButton interactive={interactive} disabled={disabled}>{children}</StudyButton>;
  return interactive ? <button type="button" className="preview-button state-control" disabled={disabled}>{children}</button>
    : <span className="preview-button state-control">{children}</span>;
}

const weeks = [32, 48, 41, 66, 54, 82, 72];
function Dashboard({ interactive = false, disabled = false, buttons = false }: { interactive?: boolean; disabled?: boolean; buttons?: boolean }) {
  return <div className="preview-dashboard">
    <StudySurface as="header" slot="header" className="preview-site-header"><span className="preview-brand"><Layers size={17} />Northstar</span><span className="preview-site-nav">Workspace</span><span className="preview-avatar">JD</span></StudySurface>
    <div className="preview-dashboard-body">
      <nav className="preview-sidebar" aria-label="Example dashboard navigation"><span className="is-current">Overview</span><span>Projects</span><span>Activity</span><span>Settings</span></nav>
      <div className="preview-dashboard-main">
        <header className="preview-dashboard-heading"><div><p className="preview-eyebrow">YOUR WORKSPACE</p><h2>Overview</h2></div><PreviewAction buttons={buttons} interactive={interactive} disabled={disabled}><Plus size={13} /> New project</PreviewAction></header>
        <div className="preview-metrics"><StudySurface slot="cards"><span>Total revenue</span><strong>$24,860</strong><small>↗ 12.8% this month</small></StudySurface><StudySurface slot="cards"><span>Active projects</span><strong>16</strong><small>4 ready to launch</small></StudySurface><StudySurface slot="cards"><span>Completion</span><strong>84%</strong><small>On track this month</small></StudySurface></div>
        <StudySurface as="section" slot="cards" className="preview-chart"><header><h3>Weekly activity</h3><span>This week</span></header><div className="preview-chart-bars" role="img" aria-label="Example weekly activity chart">
          {weeks.map((height, index) => <div key={index}><span style={{ height: `${height}%` }} /><small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][index]}</small></div>)}
        </div></StudySurface>
        <StudySurface as="section" slot="cards" className="preview-projects"><header><h3>Recent projects</h3>{buttons ? <StudyButton variant="link" interactive={interactive} disabled={disabled}>View all <ArrowUpRight size={12} /></StudyButton> : <span>View all <ArrowUpRight size={12} /></span>}</header>
          {[['Website refresh', 'In progress'], ['Brand guidelines', 'In review'], ['Product launch', 'Complete']].map(([name, status]) => <div className="preview-project-row" key={name}><span className="preview-project-icon"><Layers size={14} /></span><span>{name}</span><small>{status === 'Complete' && <Check size={11} />}{status}</small></div>)}
        </StudySurface>
      </div>
    </div>
    <StudySurface as="footer" slot="footer" className="preview-site-footer"><span>Northstar / Workspace</span><span>Everything in its place.</span></StudySurface>
  </div>;
}

interface DesignSurfaceProps {
  alignment?: { values: AlignmentConfiguration; id?: string };
  gradients?: { values: GradientsConfiguration; id?: string };
  grids?: { values: GridsConfiguration; id?: string }; containers?: { values: ContainersConfiguration; id?: string };
  density?: DesignDensity;
  surfaces?: SurfacesStudy;
  colorSettings?: DesignColorSettings; typography?: DesignTypography; composition?: Composition; typeface?: SavedTypeface; headingTypeface?: SavedTypeface; sizing?: SizingStudy; spacing?: SpacingStudy; radii?: RadiiStudy; borders?: BordersStudy;
  onInspectButton?: (variant: ButtonVariant, target: HTMLElement) => void; inspectedVariant?: ButtonVariant | null;
  buttons?: ButtonsStudy; buttonSize?: ButtonSize; loading?: boolean; interactions?: InteractionStudy; state?: InteractionState; active: boolean; template: DesignTemplate;
}

/** The editor and saved thumbnails render the same snapshot with the same visual rules. */
export function DesignPreviewSurface({ alignment, gradients, grids, containers, density, surfaces, onInspectButton, inspectedVariant, buttons, buttonSize = "medium", loading = false, interactions, state = "default", colorSettings, typography, composition, typeface, headingTypeface, sizing, spacing, radii, borders, active, template, children, onFontStatus }: DesignSurfaceProps & {
  children?: ReactNode; onFontStatus?: (status: FontLoadStatus) => void;
}) {
  const [fontStatus, setFontStatus] = useState<FontLoadStatus>("idle");
  const font = typeface?.typeface;
  const weight = typography?.body?.weight ?? typeface?.selection.fontWeight ?? font?.loading.specimenWeight ?? 400;
  const headingFont = headingTypeface?.typeface ?? font;
  const headingWeight = typography?.headings?.weight ?? (headingTypeface ? headingTypeface.selection.fontWeight ?? headingTypeface.typeface.loading.specimenWeight : weight);
  useEffect(() => {
    if (!active || !font && !headingFont) return;
    let disposed = false;
    setFontStatus("loading");
    void Promise.all([font ? loadSpecimenFont(font, weight) : Promise.resolve("idle"), headingFont ? loadSpecimenFont(headingFont, headingWeight) : Promise.resolve("idle")])
      .then(statuses => { if (!disposed) setFontStatus(statuses.includes("unavailable") ? "unavailable" : "loaded"); });
    return () => { disposed = true; };
  }, [active, font, weight, headingFont, headingWeight]);
  const system = resolveDesignSystem({ alignment, gradients, grids, containers, density, composition, colorSettings, sizing, spacing, radii, borders, interactions, buttons, surfaces });
  const { colors, spacing: scale, radii: corners, borders: edges } = system;
  const bodySize = typographySize(typography?.body, sizing), headingSize = typographySize(typography?.headings, sizing);
  const style = {
    ...interactionVariables(system.interactions),
    '--preview-alignment-text': system.alignment?.textAlign,
    '--preview-alignment-items': system.alignment?.items,
    '--preview-alignment-content': system.alignment?.content,
    '--preview-alignment-horizontal': system.alignment?.horizontal,
    '--preview-alignment-vertical': system.alignment?.vertical,
    '--preview-grid-columns': system.grid?.columns, '--preview-grid-tablet-columns': system.grid?.tabletColumns, '--preview-grid-mobile-columns': system.grid?.mobileColumns,
    '--preview-grid-gap': system.grid ? `${system.grid.gap}px` : undefined,
    '--preview-container-max-width': system.container ? system.container.mode === "fluid" ? '100%' : `${system.container.maxWidth}px` : undefined,
    '--preview-container-margin': system.container?.alignment === "start" ? '0 auto' : 'auto',
    '--preview-container-padding': system.container ? `${system.container.inset}px` : undefined,
    '--preview-body-size': bodySize === undefined ? undefined : `${bodySize}px`,
    '--preview-heading-size': headingSize === undefined ? undefined : `${headingSize}px`,
    '--preview-body-height': typography?.body?.lineHeight, '--preview-heading-height': typography?.headings?.lineHeight,
    '--preview-body-tracking': typography?.body?.letterSpacing === undefined ? undefined : `${typography.body.letterSpacing}em`,
    '--preview-heading-tracking': typography?.headings?.letterSpacing === undefined ? undefined : `${typography.headings.letterSpacing}em`,
    '--preview-bg': colors.background, '--preview-surface': colors.surface, '--preview-ink': colors.ink, '--preview-muted': colors.muted,
    '--preview-art-bg': colors.background, '--preview-art-ink': colors.ink, '--preview-art-muted': colors.muted, '--preview-art-border': edges.color,
    '--preview-accent': colors.accent, '--preview-on-accent': colors.accentInk, '--preview-border': edges.color,
    '--preview-color-1': colors.colors[0], '--preview-color-2': colors.colors[1] ?? colors.accent, '--preview-color-3': colors.colors[2] ?? colors.ink,
    '--preview-border-control-width': `${edges.control}px`, '--preview-border-card-width': `${edges.card}px`, '--preview-border-panel-width': `${edges.panel}px`,
    '--preview-border-feature-width': `${edges.feature}px`, '--preview-feature-padding': `${edges.feature ? scale.padding : 0}px`, '--preview-border-style': edges.style,
    '--preview-radius-control': `${corners.control}px`, '--preview-radius-card': `${corners.card}px`, '--preview-radius-panel': `${corners.panel}px`,
    '--preview-button-padding-x': `${system.controlSpacing.gap}px`, '--preview-button-padding-y': `${system.controlSpacing.small}px`,
    '--preview-small-gap': `${scale.small}px`, '--preview-layout-gap': `${scale.layout}px`, '--preview-gap': `${scale.gap}px`, '--preview-padding': `${scale.padding}px`, '--preview-section-gap': `${scale.section}px`, '--preview-control-height': `${scale.control}px`,
    '--preview-heading-family': headingFont ? typefaceFamily(headingFont) : 'var(--family-sans), sans-serif', '--preview-heading-weight': headingWeight,
    fontFamily: font ? typefaceFamily(font) : 'var(--family-sans), sans-serif', fontWeight: weight,
  } as CSSProperties;
  useEffect(() => { onFontStatus?.(fontStatus); }, [fontStatus, onFontStatus]);
  return <StudyButtonProvider system={system} size={buttonSize} loading={loading} onInspect={onInspectButton} inspectedVariant={inspectedVariant}><div className="design-preview-surface interaction-enabled" style={style} data-alignment={alignment ? "true" : undefined} data-grids={grids ? "true" : undefined} data-containers={containers ? "true" : undefined} data-density={density ?? "comfortable"} data-state={state} data-buttons-id={buttons?.id} data-interaction-id={interactions?.id} data-template={template} data-body-font-id={font?.id} data-heading-font-id={headingFont?.id} data-font-status={font ? fontStatus : 'idle'} data-sizing-id={sizing?.id} data-spacing-id={spacing?.id} data-radii-id={radii?.id} data-borders-id={borders?.id}>
    {children ?? (template === "landing" ? <LandingPagePreview buttons={!!buttons} /> : <Dashboard buttons={!!buttons} />)}
  </div></StudyButtonProvider>;
}

export function DesignPreview({ alignment, gradients, grids, containers, density, surfaces, inspecting = false, onInspectButton, inspectedVariant, previewSize = "medium", previewMode = "default", buttons, interactions, colorSettings, typography, composition, typeface, headingTypeface, sizing, spacing, radii, borders, sizingMessage, active, template }: DesignSurfaceProps & {
  inspecting?: boolean;
  previewSize?: ButtonSize;
  previewMode?: InteractionState | "loading";
  sizingMessage?: string;
}) {
  const [fontStatus, setFontStatus] = useState<FontLoadStatus>("idle");

  const previewState = previewMode, buttonSize = previewSize;
  return <aside className="design-preview" aria-label="Design preview">
    <DesignPreviewSurface alignment={alignment} gradients={gradients} grids={grids} containers={containers} density={density} surfaces={surfaces} onInspectButton={inspecting && buttons ? onInspectButton : undefined} inspectedVariant={inspectedVariant} buttons={buttons} buttonSize={buttonSize} loading={previewState === "loading"} interactions={interactions} state={previewState === "loading" ? "default" : previewState} colorSettings={colorSettings} typography={typography} composition={composition} typeface={typeface} headingTypeface={headingTypeface} sizing={sizing} spacing={spacing} radii={radii} borders={borders} active={active} template={template} onFontStatus={setFontStatus}>
      <div role="tabpanel" id="design-template-landing-panel" aria-labelledby="design-template-landing-tab" hidden={template !== 'landing'}><LandingPagePreview buttons={!!buttons} inspecting={inspecting} interactive={true} disabled={previewState === 'disabled'} /></div>
      <div role="tabpanel" id="design-template-dashboard-panel" aria-labelledby="design-template-dashboard-tab" hidden={template !== 'dashboard'}><Dashboard buttons={!!buttons} interactive={true} disabled={previewState === 'disabled'} /></div>
    </DesignPreviewSurface>
    {sizingMessage && <p className="design-preview__status" role="status">{sizingMessage}</p>}
    {typeface && fontStatus === 'unavailable' && <p className="design-preview__status" role="status">Font unavailable. Showing its fallback family.</p>}
  </aside>;
}
