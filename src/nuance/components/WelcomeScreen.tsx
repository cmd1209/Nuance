import { ArrowUpRight, Gem } from "lucide-react";
import type { DesignCategoryId } from "../domain/categories";
import { Icon } from "./Icon";
import "./welcome.css";

const destinations = [
  { id: "colors", title: "Color", description: "Discover palettes and shape their proportions.", action: "Explore Color", icon: "color" },
  { id: "types", title: "Type", description: "Find a typeface and try your own words.", action: "Explore Type", icon: "type" },
  { id: "form", title: "Form", description: "Explore spacing, shape, surface and behavior.", action: "Explore Form", icon: "detail" },
] as const;

export function WelcomeScreen({ hidden, designReady, returning = false, onVisit }: {
  hidden: boolean; designReady: boolean; returning?: boolean; onVisit: (section: DesignCategoryId) => void;
}) {
  return <section className="nuance-welcome" hidden={hidden} aria-labelledby="welcome-heading">
    <div className="nuance-welcome__introduction">
      <h1 id="welcome-heading" tabIndex={-1}>{returning
        ? "Let’s pick up where you left off."
        : "Find your next design direction."}</h1>
      <p>{returning
        ? "Revisit your saved ingredients, or explore a new direction."
        : "Explore color, type and form. Save something from each to unlock Design."}</p>
    </div>
    <div className="nuance-welcome__destinations">
      <h2>{returning ? "Keep exploring your ingredients" : "Start with an ingredient"}</h2>
      <div className="nuance-welcome__grid">
        {destinations.map(({ id, title, description, action, icon }) => <div key={id} className="welcome-card">
          <Icon name={icon} size={24} />
          <h3>{title}</h3>
          <p className="welcome-card__description">{description}</p>
          <button type="button" className="welcome-card__action" aria-label={action} title={action} onClick={() => onVisit(id)}><ArrowUpRight size={18} aria-hidden="true" /></button>
        </div>)}
        <div className={`welcome-card${designReady ? "" : " is-inactive"}`}>
          <Gem size={24} strokeWidth={1.5} aria-hidden="true" />
          <h3>Design</h3>
          <p className="welcome-card__description" id="design-unlock-requirement">{designReady
            ? "Bring Color, Type and Form into one direction." : "Unlocks after you save colors, fonts and forms."}</p>
          <button type="button" className="welcome-card__action" disabled={!designReady} onClick={() => onVisit("designs")}
            aria-label="View Design" aria-describedby={!designReady ? "design-unlock-requirement" : undefined}>
            <ArrowUpRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </section>;
}
