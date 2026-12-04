import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowUpRight, ArrowRight, Layers, Check, Plus } from "lucide-react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { Composition } from "../domain/composition";
import type { SizingStudy } from "../domain/formStudies";
import { typefaceFamily } from "../domain/typefaces";
import { previewColors, previewSizing } from "../domain/designPreview";
import { loadSpecimenFont, type FontLoadStatus } from "../typography/fontLoading";
import { DesignTabs } from "./DesignTabs";
import "./design-preview.css";

import type { DesignTemplate } from "../domain/designs";
const templates = [{ value: "landing", label: "Landing page" }, { value: "dashboard", label: "Dashboard" }] as const;

function LandingPage() {
  return <div className="preview-landing">
    <header className="preview-site-header"><span className="preview-brand"><Layers size={17} />Northstar</span><span className="preview-site-nav">Our work <span>About us</span></span><span className="preview-mini-link">Let’s talk <ArrowUpRight size={13} /></span></header>
    <div className="preview-hero">
      <p className="preview-eyebrow">A LITTLE SPACE. A BIG IDEA.</p>
      <h2 className="preview-hero-title">Good things<br />start with a new perspective.</h2>
      <p className="preview-copy">We bring thoughtful ideas to life. Discover a simpler way to make something that matters.</p>
      <div className="preview-hero-actions"><span className="preview-button">Explore our work <ArrowRight size={14} /></span><span className="preview-text-link">Meet the studio</span></div>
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
function Dashboard() {
  return <div className="preview-dashboard">
    <header className="preview-site-header"><span className="preview-brand"><Layers size={17} />Northstar</span><span className="preview-site-nav">Workspace</span><span className="preview-avatar">JD</span></header>
    <div className="preview-dashboard-body">
      <nav className="preview-sidebar" aria-label="Example dashboard navigation"><span className="is-current">Overview</span><span>Projects</span><span>Activity</span><span>Settings</span></nav>
      <div className="preview-dashboard-main">
        <header className="preview-dashboard-heading"><div><p className="preview-eyebrow">YOUR WORKSPACE</p><h2>Overview</h2></div><span className="preview-button"><Plus size={13} /> New project</span></header>
        <div className="preview-metrics"><div><span>Total revenue</span><strong>$24,860</strong><small>↗ 12.8% this month</small></div><div><span>Active projects</span><strong>16</strong><small>4 ready to launch</small></div><div><span>Completion</span><strong>84%</strong><small>On track this month</small></div></div>
        <section className="preview-chart"><header><h3>Weekly activity</h3><span>This week</span></header><div className="preview-chart-bars" role="img" aria-label="Example weekly activity chart">
          {weeks.map((height, index) => <div key={index}><span style={{ height: `${height}%` }} /><small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][index]}</small></div>)}
        </div></section>
        <section className="preview-projects"><header><h3>Recent projects</h3><span>View all <ArrowUpRight size={12} /></span></header>
          {[['Website refresh', 'In progress'], ['Brand guidelines', 'In review'], ['Product launch', 'Complete']].map(([name, status]) => <div className="preview-project-row" key={name}><span className="preview-project-icon"><Layers size={14} /></span><span>{name}</span><small>{status === 'Complete' && <Check size={11} />}{status}</small></div>)}
        </section>
      </div>
    </div>
    <footer className="preview-site-footer"><span>Northstar / Workspace</span><span>Everything in its place.</span></footer>
  </div>;
}

export function DesignPreview({ composition, typeface, sizing, active, template, onTemplateChange, actions }: {
  actions?: ReactNode; template: DesignTemplate; onTemplateChange: (template: DesignTemplate) => void;
  composition?: Composition; typeface?: SavedTypeface; sizing?: SizingStudy; active: boolean;
}) {
  const [fontStatus, setFontStatus] = useState<FontLoadStatus>("idle");
  const font = typeface?.typeface;
  const weight = typeface?.selection.fontWeight ?? font?.loading.specimenWeight ?? 400;
  useEffect(() => {
    if (!active || !font) return;
    let disposed = false;
    setFontStatus("loading");
    void loadSpecimenFont(font, weight).then(status => { if (!disposed) setFontStatus(status); });
    return () => { disposed = true; };
  }, [active, font, weight]);
  const colors = previewColors(composition), scale = previewSizing(sizing);
  const style = {
    '--preview-bg': colors.background, '--preview-surface': colors.surface, '--preview-ink': colors.ink, '--preview-muted': colors.muted,
    '--preview-accent': colors.accent, '--preview-on-accent': colors.accentInk, '--preview-border': colors.border,
    '--preview-color-1': colors.colors[0], '--preview-color-2': colors.colors[1] ?? colors.accent, '--preview-color-3': colors.colors[2] ?? colors.ink,
    '--preview-gap': `${scale.gap}px`, '--preview-padding': `${scale.padding}px`, '--preview-section-gap': `${scale.section}px`, '--preview-control-height': `${scale.control}px`,
    fontFamily: font ? typefaceFamily(font) : 'var(--family-sans), sans-serif', fontWeight: weight,
  } as CSSProperties;
  const missing = [!composition && 'a palette', !typeface && 'a typeface', !sizing && 'a Sizing study'].filter(Boolean);
  return <aside className="design-preview" aria-label="Design preview">
    <div className="design-preview-surface" style={style} data-template={template} data-font-status={font ? fontStatus : 'idle'} data-sizing-id={sizing?.id}>
      <div role="tabpanel" id="design-template-landing-panel" aria-labelledby="design-template-landing-tab" hidden={template !== 'landing'}><LandingPage /></div>
      <div role="tabpanel" id="design-template-dashboard-panel" aria-labelledby="design-template-dashboard-tab" hidden={template !== 'dashboard'}><Dashboard /></div>
    </div>
    <footer className="design-preview__toolbar">
      <DesignTabs label="Preview template" prefix="design-template" value={template} options={templates} onChange={onTemplateChange} />
      {actions}
    </footer>
    <p className="design-preview__status" role="status">{missing.length ? `Choose ${missing.join(', ')} to personalize the preview. Unselected ingredients use neutral defaults.` : 'Your selected ingredients, together.'}</p>
    {font && fontStatus === 'unavailable' && <p className="design-preview__status" role="status">Font unavailable. Showing its fallback family.</p>}
    <p className="design-preview__caption">Illustrative content</p>
  </aside>;
}
