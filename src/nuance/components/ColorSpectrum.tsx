import { useId, useMemo, useState, type ReactNode } from "react";
import { SlidersVertical } from "lucide-react";
import type { Composition } from "../domain/composition";
import { colorSpectrum } from "../domain/colorSpectrum";
import { Button } from "./Button";
import "./color-spectrum.css";

/** A read-only view of derived shades; the saved composition remains the source of truth. */
export function ColorSpectrum({ composition, children }: { composition: Composition; children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const families = useMemo(() => expanded ? composition.colors.map((color, index) => ({ ...colorSpectrum(color.hex), id: color.id, name: color.name || `Color ${index + 1}` })) : [], [composition.colors, expanded]);
  return <>
    <div className="composition-actions color-composition-actions" role="group" aria-label="Composition actions">
      <div className="color-composition-actions__tools">{children}</div>
      <div className="color-composition-actions__advanced">
    <Button className="composition-action color-spectrum__toggle" aria-label="Advanced" title="Advanced colors" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(previous => !previous)}
      leadingIcon={<SlidersVertical size={20} aria-hidden="true" />} />
      </div>
    </div>
    {expanded && <div className="color-spectrum"><section id={id} aria-label="Extended palette" className="color-spectrum__content">
      <header className="color-spectrum__heading"><h2>Shades</h2><p>· Original color</p></header>
      {families.map(family => <section key={family.id} className="color-spectrum__family" aria-label={`${family.name} shades`}>
        <header className="color-spectrum__identity">
          <button type="button" className="color-spectrum__original" aria-label={`${family.name}, original ${family.original}`} title={`Original · ${family.original}`}
            onClick={event => event.currentTarget.closest(".color-spectrum__family")?.querySelector<HTMLButtonElement>('[data-original="true"]')?.focus()}>
            <span style={{ backgroundColor: family.original }} aria-hidden="true" />
          </button>
          <h3>{family.name}</h3>
        </header>
        <div className="color-spectrum__shades" role="group" aria-label={`${family.name} generated shades`}>
          {family.shades.map(shade => <button key={shade.step} type="button" className="color-spectrum__shade"
            data-original={shade.original} aria-label={`${family.name}, ${shade.step}, ${shade.hex}${shade.original ? ", original" : ""}`} title={`${shade.original ? "Original · " : ""}${shade.step} · ${shade.hex}`}>
            <span className="color-spectrum__chip" style={{ backgroundColor: shade.hex }} aria-hidden="true" /><span>{shade.step}{shade.original ? " ·" : ""}</span>
          </button>)}
        </div>
      </section>)}
    </section></div>}
  </>;
}
