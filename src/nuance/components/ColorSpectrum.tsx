import { useId, useMemo, useState, type ReactNode } from "react";
import { SlidersVertical } from "lucide-react";
import type { Composition } from "../domain/composition";
import { colorSpectrum } from "../domain/colorSpectrum";
import { Button } from "./Button";
import "./color-spectrum.css";

/** A read-only view of derived shades; the saved composition remains the source of truth. */
export function ColorSpectrum({ composition, children }: { composition: Composition; children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [inspected, setInspected] = useState<{ colorId: string; step: number | "original" } | null>(null);
  const id = useId();
  const families = useMemo(() => expanded ? composition.colors.map((color, index) => ({ ...colorSpectrum(color.hex), id: color.id, name: color.name || `Color ${index + 1}` })) : [], [composition.colors, expanded]);
  const family = families.find(item => item.id === inspected?.colorId);
  const hex = inspected?.step === "original" ? family?.original : family?.shades.find(shade => shade.step === inspected?.step)?.hex;
  return <>
    <div className="composition-actions color-composition-actions" role="group" aria-label="Composition actions">
      <div className="color-composition-actions__tools">{children}</div>
      <div className="color-composition-actions__advanced">
    <Button className="composition-action color-spectrum__toggle" aria-label="Advanced" title="Advanced colors" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(previous => !previous)}
      leadingIcon={<SlidersVertical size={20} aria-hidden="true" />} />
      </div>
    </div>
    {expanded && <div className="color-spectrum"><section id={id} aria-label="Extended palette" className="color-spectrum__content">
      <header className="color-spectrum__heading"><h2>Shades</h2><p>Originals preserved. Select a shade to inspect.</p></header>
      {families.map(family => <section key={family.id} className="color-spectrum__family" aria-label={`${family.name} shades`}>
        <header className="color-spectrum__identity">
          <h3>{family.name}</h3>
          <button type="button" className="color-spectrum__original" aria-label={`${family.name}, original ${family.original}`} title={`Original · ${family.original}`}
            onClick={() => setInspected({ colorId: family.id, step: "original" })}>
            <span style={{ backgroundColor: family.original }} aria-hidden="true" />{family.original}
          </button>
        </header>
        <div className="color-spectrum__shades" role="group" aria-label={`${family.name} generated shades`}>
          {family.shades.map(shade => <button key={shade.step} type="button" className="color-spectrum__shade"
            aria-label={`${family.name}, ${shade.step}, ${shade.hex}`} title={`${shade.step} · ${shade.hex}`}
            aria-pressed={inspected?.colorId === family.id && inspected.step === shade.step}
            onClick={() => setInspected({ colorId: family.id, step: shade.step })}>
            <span className="color-spectrum__chip" style={{ backgroundColor: shade.hex }} aria-hidden="true" /><span>{shade.step}</span>
          </button>)}
        </div>
      </section>)}
      <p className="color-spectrum__readout" role="status">{hex && family ? <>{family.name} · {inspected?.step === "original" ? "Original" : inspected?.step} <span>{hex}</span></> : "50 — light · 950 — dark"}</p>
    </section></div>}
  </>;
}
