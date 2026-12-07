import { Select } from "./Select";
import { StudyButton, StudyButtonProvider } from "./form/StudyButton";
import { BUTTON_SIZES, type ButtonSize } from "../domain/buttons";
import { INTERACTION_STATES, type InteractionState } from "../domain/interactions";
import type { DesignColorSettings } from "../domain/designColors";
import { typographySize, type DesignTypography } from "../domain/designTypography";
import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowUpRight, ArrowRight, Layers, Check, Plus } from "lucide-react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { Composition } from "../domain/composition";
import type { SizingStudy, SpacingStudy, RadiiStudy, BordersStudy, ButtonsStudy, InteractionStudy } from "../domain/formStudies";
import { typefaceFamily } from "../domain/typefaces";
import { previewColors, previewSizing, previewRadii, previewBorders, previewInteractions, interactionVariables } from "../domain/designPreview";
import { loadSpecimenFont, type FontLoadStatus } from "../typography/fontLoading";
import { DesignTabs } from "./DesignTabs";
import "./design-preview.css";
import "./form/interaction-states.css";

import type { DesignTemplate } from "../domain/designs";
const templates = [{ value: "landing", label: "Landing page" }, { value: "dashboard", label: "Dashboard" }] as const;

function PreviewAction({ interactive, disabled, children, buttons = false }: { interactive: boolean; disabled: boolean; children: ReactNode; buttons?: boolean }) {
  if (buttons) return <StudyButton interactive={interactive} disabled={disabled}>{children}</StudyButton>;
  return interactive ? <button type="button" className="preview-button state-control" disabled={disabled}>{children}</button>
    : <span className="preview-button state-control">{children}</span>;
}

function LandingPage({ interactive = false, disabled = false, buttons = false }: { interactive?: boolean; disabled?: boolean; buttons?: boolean }) {
  return <div className="preview-landing">
    <header className="preview-site-header"><span className="preview-brand"><Layers size={17} />Northstar</span><span className="preview-site-nav">Our work {buttons ? <StudyButton variant="ghost" interactive={interactive} disabled={disabled}>About us</StudyButton> : <span>About us</span>}</span>{buttons ? <StudyButton variant="outline" interactive={interactive} disabled={disabled}>Let’s talk <ArrowUpRight size={13} /></StudyButton> : <span className="preview-mini-link">Let’s talk <ArrowUpRight size={13} /></span>}</header>
    <div className="preview-hero">
      <p className="preview-eyebrow">A LITTLE SPACE. A BIG IDEA.</p>
      <h2 className="preview-hero-title">Good things<br />start with a new perspective.</h2>
      <p className="preview-copy">We bring thoughtful ideas to life. Discover a simpler way to make something that matters.</p>
      <div className="preview-hero-actions"><PreviewAction buttons={buttons} interactive={interactive} disabled={disabled}>Explore our work <ArrowRight size={14} /></PreviewAction>{buttons ? <StudyButton variant="secondary" interactive={interactive} disabled={disabled}>Meet the studio</StudyButton> : <span className="preview-text-link">Meet the studio</span>}</div>
      <div className="preview-art" aria-hidden="true"><div /><div /><div /><span>Different by design.</span></div>
    </div>
    <section className="preview-features" aria-label="Example services">
      <div><p className="preview-eyebrow">01 / DISCOVER</p><h3>Find your direction</h3><p className="preview-copy">A fresh perspective on what comes next.</p></div>
      <div><p className="preview-eyebrow">02 / CREATE</p><h3>Make it meaningful</h3><p className="preview-copy">Thoughtful details. A lasting impression.</p></div>
    </section>
    <footer className="preview-site-footer"><span>Northstar © Studio</span><span>Made with intention.</span></footer>
  </div>;
}

const weeks = [32, 48, 41, 66, 54, 82, 72];
function Dashboard({ interactive = false, disabled = false, buttons = false }: { interactive?: boolean; disabled?: boolean; buttons?: boolean }) {
  return <div className="preview-dashboard">
    <header className="preview-site-header"><span className="preview-brand"><Layers size={17} />Northstar</span><span className="preview-site-nav">Workspace</span><span className="preview-avatar">JD</span></header>
    <div className="preview-dashboard-body">
      <nav className="preview-sidebar" aria-label="Example dashboard navigation"><span className="is-current">Overview</span><span>Projects</span><span>Activity</span><span>Settings</span></nav>
      <div className="preview-dashboard-main">
        <header className="preview-dashboard-heading"><div><p className="preview-eyebrow">YOUR WORKSPACE</p><h2>Overview</h2></div><PreviewAction buttons={buttons} interactive={interactive} disabled={disabled}><Plus size={13} /> New project</PreviewAction></header>
        <div className="preview-metrics"><div><span>Total revenue</span><strong>$24,860</strong><small>↗ 12.8% this month</small></div><div><span>Active projects</span><strong>16</strong><small>4 ready to launch</small></div><div><span>Completion</span><strong>84%</strong><small>On track this month</small></div></div>
        <section className="preview-chart"><header><h3>Weekly activity</h3><span>This week</span></header><div className="preview-chart-bars" role="img" aria-label="Example weekly activity chart">
          {weeks.map((height, index) => <div key={index}><span style={{ height: `${height}%` }} /><small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][index]}</small></div>)}
        </div></section>
        <section className="preview-projects"><header><h3>Recent projects</h3>{buttons ? <StudyButton variant="link" interactive={interactive} disabled={disabled}>View all <ArrowUpRight size={12} /></StudyButton> : <span>View all <ArrowUpRight size={12} /></span>}</header>
          {[['Website refresh', 'In progress'], ['Brand guidelines', 'In review'], ['Product launch', 'Complete']].map(([name, status]) => <div className="preview-project-row" key={name}><span className="preview-project-icon"><Layers size={14} /></span><span>{name}</span><small>{status === 'Complete' && <Check size={11} />}{status}</small></div>)}
        </section>
      </div>
    </div>
    <footer className="preview-site-footer"><span>Northstar / Workspace</span><span>Everything in its place.</span></footer>
  </div>;
}

interface DesignSurfaceProps {
  colorSettings?: DesignColorSettings; typography?: DesignTypography; composition?: Composition; typeface?: SavedTypeface; headingTypeface?: SavedTypeface; sizing?: SizingStudy; spacing?: SpacingStudy; radii?: RadiiStudy; borders?: BordersStudy;
  buttons?: ButtonsStudy; buttonSize?: ButtonSize; loading?: boolean; interactions?: InteractionStudy; state?: InteractionState; active: boolean; template: DesignTemplate;
}

/** The editor and saved thumbnails render the same snapshot with the same visual rules. */
export function DesignPreviewSurface({ buttons, buttonSize = "medium", loading = false, interactions, state = "default", colorSettings, typography, composition, typeface, headingTypeface, sizing, spacing, radii, borders, active, template, children, onFontStatus }: DesignSurfaceProps & {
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
  const colors = previewColors(composition, colorSettings), scale = previewSizing(sizing, spacing), corners = previewRadii(sizing, radii), edges = previewBorders(composition, sizing, borders, colorSettings);
  const bodySize = typographySize(typography?.body, sizing), headingSize = typographySize(typography?.headings, sizing);
  const style = {
    ...interactionVariables(previewInteractions(composition, colorSettings, interactions?.values)),
    '--preview-body-size': bodySize === undefined ? undefined : `${bodySize}px`,
    '--preview-heading-size': headingSize === undefined ? undefined : `${headingSize}px`,
    '--preview-body-height': typography?.body?.lineHeight, '--preview-heading-height': typography?.headings?.lineHeight,
    '--preview-body-tracking': typography?.body?.letterSpacing === undefined ? undefined : `${typography.body.letterSpacing}em`,
    '--preview-heading-tracking': typography?.headings?.letterSpacing === undefined ? undefined : `${typography.headings.letterSpacing}em`,
    '--preview-bg': colors.background, '--preview-surface': colors.surface, '--preview-ink': colors.ink, '--preview-muted': colors.muted,
    '--preview-accent': colors.accent, '--preview-on-accent': colors.accentInk, '--preview-border': edges.color,
    '--preview-color-1': colors.colors[0], '--preview-color-2': colors.colors[1] ?? colors.accent, '--preview-color-3': colors.colors[2] ?? colors.ink,
    '--preview-border-control-width': `${edges.control}px`, '--preview-border-card-width': `${edges.card}px`, '--preview-border-panel-width': `${edges.panel}px`,
    '--preview-border-feature-width': `${edges.feature}px`, '--preview-feature-padding': `${edges.feature ? scale.padding : 0}px`, '--preview-border-style': edges.style,
    '--preview-radius-control': `${corners.control}px`, '--preview-radius-card': `${corners.card}px`, '--preview-radius-panel': `${corners.panel}px`,
    '--preview-small-gap': `${scale.small}px`, '--preview-layout-gap': `${scale.layout}px`, '--preview-gap': `${scale.gap}px`, '--preview-padding': `${scale.padding}px`, '--preview-section-gap': `${scale.section}px`, '--preview-control-height': `${scale.control}px`,
    '--preview-heading-family': headingFont ? typefaceFamily(headingFont) : 'var(--family-sans), sans-serif', '--preview-heading-weight': headingWeight,
    fontFamily: font ? typefaceFamily(font) : 'var(--family-sans), sans-serif', fontWeight: weight,
  } as CSSProperties;
  useEffect(() => { onFontStatus?.(fontStatus); }, [fontStatus, onFontStatus]);
  return <StudyButtonProvider spacing={spacing} buttons={buttons} size={buttonSize} loading={loading} composition={composition} colorSettings={colorSettings} sizing={sizing} radii={radii} borders={borders} interactions={interactions}><div className={`design-preview-surface${interactions || buttons ? " interaction-enabled" : ""}`} style={style} data-state={interactions || buttons ? state : "default"} data-buttons-id={buttons?.id} data-interaction-id={interactions?.id} data-template={template} data-body-font-id={font?.id} data-heading-font-id={headingFont?.id} data-font-status={font ? fontStatus : 'idle'} data-sizing-id={sizing?.id} data-spacing-id={spacing?.id} data-radii-id={radii?.id} data-borders-id={borders?.id}>
    {children ?? (template === "landing" ? <LandingPage buttons={!!buttons} /> : <Dashboard buttons={!!buttons} />)}
  </div></StudyButtonProvider>;
}

export function DesignPreview({ buttons, interactions, colorSettings, typography, composition, typeface, headingTypeface, sizing, spacing, radii, borders, sizingMessage, active, template, onTemplateChange, actions }: DesignSurfaceProps & {
  actions?: ReactNode; sizingMessage?: string; onTemplateChange: (template: DesignTemplate) => void;
}) {
  const [fontStatus, setFontStatus] = useState<FontLoadStatus>("idle");

  const [previewState, setPreviewState] = useState<InteractionState | "loading">("default");
  const [buttonSize, setButtonSize] = useState<ButtonSize>("medium");
  useEffect(() => { setPreviewState("default"); setButtonSize("medium"); }, [interactions?.id, buttons?.id]);
  return <aside className="design-preview" aria-label="Design preview">
    <DesignPreviewSurface buttons={buttons} buttonSize={buttonSize} loading={previewState === "loading"} interactions={interactions} state={previewState === "loading" ? "default" : previewState} colorSettings={colorSettings} typography={typography} composition={composition} typeface={typeface} headingTypeface={headingTypeface} sizing={sizing} spacing={spacing} radii={radii} borders={borders} active={active} template={template} onFontStatus={setFontStatus}>
      <div role="tabpanel" id="design-template-landing-panel" aria-labelledby="design-template-landing-tab" hidden={template !== 'landing'}><LandingPage buttons={!!buttons} interactive={!!interactions || !!buttons} disabled={previewState === 'disabled'} /></div>
      <div role="tabpanel" id="design-template-dashboard-panel" aria-labelledby="design-template-dashboard-tab" hidden={template !== 'dashboard'}><Dashboard buttons={!!buttons} interactive={!!interactions || !!buttons} disabled={previewState === 'disabled'} /></div>
    </DesignPreviewSurface>
    <footer className="design-preview__toolbar">
      <DesignTabs label="Preview template" prefix="design-template" value={template} options={templates} onChange={onTemplateChange} />
      {(interactions || buttons) && <label className="design-preview__state">State
        <Select aria-label="Interaction preview state" value={previewState} onChange={event => setPreviewState(event.target.value as InteractionState | "loading")}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}{buttons && <option value="loading">Loading</option>}
        </Select>
      </label>}
      {buttons && <label className="design-preview__state">Size
        <Select aria-label="Button preview size" value={buttonSize} onChange={event => setButtonSize(event.target.value as ButtonSize)}>
          {BUTTON_SIZES.map(size => <option key={size} value={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
        </Select>
      </label>}
      {actions}
    </footer>
    {sizingMessage && <p className="design-preview__status" role="status">{sizingMessage}</p>}
    {typeface && fontStatus === 'unavailable' && <p className="design-preview__status" role="status">Font unavailable. Showing its fallback family.</p>}
  </aside>;
}
