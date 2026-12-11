import { ArrowDown, ArrowRight, ArrowUpRight, Asterisk, Check, Compass, Globe2, MoveUpRight } from "lucide-react";
import { type MouseEvent, type ReactNode } from "react";
import type { ButtonVariant } from "../domain/buttons";
import { StudyButton } from "./form/StudyButton";
import { StudySurface } from "./form/StudySurface";
import "./landing-preview.css";

interface LandingProps { interactive?: boolean; disabled?: boolean; buttons?: boolean; inspecting?: boolean }
type Destination = "work" | "studio" | "contact";

function LandingAction({ interactive = false, disabled = false, buttons = false, target, variant = "primary", children }: LandingProps & {
  target: Destination; variant?: ButtonVariant; children: ReactNode;
}) {
  return <span className="landing-action" data-preview-target={target}>
    {buttons ? <StudyButton variant={variant} interactive={interactive} disabled={disabled}>{children}</StudyButton>
      : interactive ? <button type="button" className={`preview-button state-control landing-button--${variant}`} disabled={disabled}>{children}</button>
        : <span className={`preview-button state-control landing-button--${variant}`}>{children}</span>}
  </span>;
}

function LandscapeArtwork() {
  return <svg className="landing-landscape" viewBox="0 0 640 480" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <path className="landing-landscape__sky" d="M0 0h640v480H0z" />
    <circle className="landing-landscape__sun" cx="444" cy="137" r="68" />
    <path className="landing-landscape__far" d="M-30 297 146 117l128 136 89-79 151 161 156-94v269H-30z" />
    <path className="landing-landscape__middle" d="m-30 335 178-101 134 96 181-105 207 113v172H-30z" />
    <path className="landing-landscape__near" d="M-30 393c119-99 210-53 333-10 140 49 221-58 367-12v139H-30z" />
    <path className="landing-landscape__trail" d="M335 480c-81-39-95-55-39-74 55-18 83-33 42-46" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}

function FeaturedProject() {
  return <figure className="landing-featured-project">
    <div className="preview-art landing-project-art" role="img" aria-label="Fieldwork outdoor brand concept, with a mountain landscape and a coordinated field guide">
      <div className="landing-project-poster">
        <div className="landing-poster-top"><span><Compass size={14} />Fieldwork</span><span>GO FIND YOUR OUTSIDE.</span></div>
        <LandscapeArtwork />
        <div className="landing-poster-bottom"><span>A little closer<br />to the wild.</span><ArrowUpRight size={25} /></div>
      </div>
      <div className="landing-field-guide" aria-hidden="true"><Compass size={24} /><span>THE<br />FIELD<br />GUIDE.</span><small>TAKE THE LONG WAY HOME.</small><span className="landing-guide-edition">01 — EVERYDAY EXPLORATION</span></div>
      <span className="landing-art-caption">STRATEGY · IDENTITY · DIGITAL</span>
    </div>
    <figcaption><span>In focus — Fieldwork</span><span>A new direction for the everyday outdoors.<ArrowUpRight size={13} /></span></figcaption>
  </figure>;
}

function LandingHeader(props: LandingProps) {
  return <StudySurface as="header" slot="header" className="preview-site-header landing-header">
    <span className="preview-brand landing-brand"><Asterisk size={25} strokeWidth={1.6} aria-hidden="true" />northstar<span className="landing-brand-dot">®</span></span>
    <nav className="landing-nav" aria-label="Studio preview navigation">
      <LandingAction {...props} target="work" variant="ghost">Our work</LandingAction>
      <LandingAction {...props} target="studio" variant="ghost">About us</LandingAction>
    </nav>
    <LandingAction {...props} target="contact" variant="outline">Let’s talk<ArrowUpRight size={14} aria-hidden="true" /></LandingAction>
  </StudySurface>;
}

function LandingHero(props: LandingProps) {
  return <StudySurface as="section" slot="hero" className="landing-hero" aria-label="Introduction">
    <div className="landing-hero-copy">
      <p className="preview-eyebrow landing-eyebrow"><span className="landing-status-dot" />INDEPENDENT DESIGN STUDIO</p>
      <h2 className="preview-hero-title">A clear idea.<br />A lasting<br /> <span>impression.</span></h2>
      <p className="preview-copy landing-intro">We build brands and digital experiences for people doing things differently. Clear thinking. Distinctive design. Made to work in the real world.</p>
      <div className="preview-hero-actions landing-hero-actions">
        <LandingAction {...props} target="work">Explore our work<ArrowRight size={15} aria-hidden="true" /></LandingAction>
        <LandingAction {...props} target="studio" variant="secondary">Meet the studio</LandingAction>
      </div>
      <p className="landing-hero-note"><Globe2 size={12} aria-hidden="true" />A small team. An open world.</p>
    </div>
    <FeaturedProject />
  </StudySurface>;
}

function SelectedWork(props: LandingProps) {
  return <StudySurface as="section" slot="work" className="landing-work landing-section" data-preview-section="work" aria-label="Selected work">
    <header className="landing-section-heading"><div><p className="preview-eyebrow">A FEW RECENT COLLABORATIONS</p><h3>Good work. Good people.</h3></div><span className="landing-section-number">01 / SELECTED WORK</span></header>
    <div className="landing-work-grid">
      <StudySurface as="article" slot="cards" className="landing-work-card">
        <div className="landing-work-visual landing-forma" role="img" aria-label="Forma homeware identity concept on a set of sculptural product cards">
          <span className="landing-forma-wordmark">forma.</span>
          <div className="landing-object-card"><span>OBJECTS FOR<br />EVERY DAY.</span><div className="landing-vase"><span /></div><small>THE QUIET COLLECTION — NO. 04</small></div>
          <span className="landing-visual-note">LESS, BUT BETTER.</span>
        </div>
        <div className="landing-project-description"><div><h3>Forma</h3><p>Everyday objects. A new point of view.</p></div><ArrowUpRight size={18} aria-hidden="true" /></div>
        <p className="landing-project-tags">Brand strategy<span>Visual identity</span><span>Art direction</span></p>
      </StudySurface>
      <StudySurface as="article" slot="cards" className="landing-work-card">
        <div className="landing-work-visual landing-common" role="img" aria-label="Common Ground cultural journal concept with an editorial cover and a typographic poster">
          <div className="landing-common-poster"><span>COMMON<br />GROUND</span><div className="landing-common-symbol"><Asterisk strokeWidth={0.75} /></div><small>NEW IDEAS. SHARED SPACES.</small></div>
          <div className="landing-journal"><span>common<br />ground<span>↗</span></span><div /><small>ISSUE 01<br />THE ART OF COMING TOGETHER.</small></div>
          <span className="landing-visual-note">CULTURE IS A CONVERSATION.</span>
        </div>
        <div className="landing-project-description"><div><h3>Common Ground</h3><p>A place for culture to come together.</p></div><ArrowUpRight size={18} aria-hidden="true" /></div>
        <p className="landing-project-tags">Positioning<span>Editorial</span><span>Digital experience</span></p>
      </StudySurface>
    </div>
    <div className="landing-work-end"><p>Different challenges. The same thoughtful approach.</p><LandingAction {...props} target="contact" variant="link">Have something in mind?<ArrowUpRight size={14} aria-hidden="true" /></LandingAction></div>
  </StudySurface>;
}

function StudioApproach(props: LandingProps) {
  return <StudySurface as="section" slot="studio" className="landing-studio landing-section" data-preview-section="studio" aria-label="About the studio">
    <div className="landing-studio-intro"><p className="preview-eyebrow">02 / HOW WE WORK</p><h3>Small by choice.<br />Ambitious by nature.</h3><p className="preview-copy">You work directly with the people doing the thinking and making. From the first conversation to the final detail, we bring curiosity, honesty and a shared sense of purpose.</p><LandingAction {...props} target="contact" variant="ghost">A good place to start<ArrowUpRight size={14} aria-hidden="true" /></LandingAction></div>
    <div className="preview-features landing-services" aria-label="Studio services">
      {[
        ["01", "Find the right direction", "Strategy & positioning", "Research, brand strategy and a clear point of view to build on."],
        ["02", "Make it unmistakable", "Brand & identity", "Names, identities and visual systems that feel like you."],
        ["03", "Bring it to life", "Digital & experience", "Useful websites and digital products, designed around real people."],
      ].map(([number, title, category, copy]) => <div key={number}><span className="landing-service-number">{number}</span><div><p className="preview-eyebrow">{category}</p><h3>{title}</h3><p className="preview-copy">{copy}</p></div><MoveUpRight size={16} aria-hidden="true" /></div>)}
    </div>
  </StudySurface>;
}

function LandingFooter(props: LandingProps) {
  return <footer className="landing-footer" data-preview-section="contact">
    <StudySurface slot="contact" className="landing-contact"><div><p className="preview-eyebrow">03 / YOUR NEXT CHAPTER</p><h3>Something in mind?<br />Let’s make it happen.</h3><p className="preview-copy">A new brand, a better website, or a question worth exploring. We’d love to hear it.</p></div><div className="landing-contact-details"><span className="landing-contact-icon"><ArrowUpRight size={36} strokeWidth={1.2} aria-hidden="true" /></span><span className="landing-email">hello@northstar.studio</span><span><Check size={12} aria-hidden="true" />Open for new collaborations</span></div></StudySurface>
    <StudySurface slot="footer" className="preview-site-footer landing-footer-bottom"><span className="preview-brand landing-brand"><Asterisk size={20} aria-hidden="true" />northstar</span><span>Independent minds. Shared ambition.</span><LandingAction {...props} target="work" variant="link">Back to the work<ArrowDown size={12} className="landing-back-arrow" aria-hidden="true" /></LandingAction></StudySurface>
  </footer>;
}

/** A composed example page; each section can later become a selectable template. */
export function LandingPagePreview({ interactive = false, disabled = false, buttons = false, inspecting = false }: LandingProps) {
  function navigate(event: MouseEvent<HTMLDivElement>) {
    if (!interactive || disabled || inspecting && buttons || !(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLElement>("[data-preview-target]");
    const target = trigger?.dataset.previewTarget;
    if (!target || !["work", "studio", "contact"].includes(target)) return;
    event.currentTarget.querySelector<HTMLElement>(`[data-preview-section="${target}"]`)?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const props = { interactive, disabled, buttons };
  return <div className="preview-landing" onClick={navigate}>
    <LandingHeader {...props} />
    <LandingHero {...props} />
    <div className="landing-capabilities" aria-label="Studio disciplines"><span>FROM THE FIRST IDEA TO WHAT’S NEXT.</span><div><span>Strategy</span><span>Branding</span><span>Digital</span><Asterisk size={16} aria-hidden="true" /></div></div>
    <SelectedWork {...props} />
    <StudioApproach {...props} />
    <LandingFooter {...props} />
  </div>;
}
