import { useId, useMemo, useState, type ReactNode } from "react";
import { Check, Copy, SlidersVertical } from "lucide-react";
import type { Composition } from "../domain/composition";
import { colorSpectrum } from "../domain/colorSpectrum";
import { Button } from "./Button";
import "./color-spectrum.css";

/** A read-only view of derived shades; the saved composition remains the source of truth. */
export function ColorSpectrum({ composition, children }: { composition: Composition; children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<{ colorId: string; step: number; left: number; below: boolean } | null>(null);
  const [feedback, setFeedback] = useState<{ hex: string; copied: boolean } | null>(null);
  const id = useId();
  function showShade(colorId: string, step: number, button: HTMLButtonElement, below = false) {
    const row = button.parentElement!;
    setPreview({ colorId, step, left: button.offsetLeft + button.offsetWidth / 2 - 112, below: below || row.getBoundingClientRect().top < 208 });
  }
  function originalShade(button: HTMLButtonElement) {
    return button.closest(".color-spectrum__family")?.querySelector<HTMLButtonElement>('[data-original="true"]');
  }
  async function copyHex(hex: string) {
    try {
      await navigator.clipboard.writeText(hex);
      setFeedback({ hex, copied: true });
    } catch { setFeedback({ hex, copied: false }); }
  }
  const families = useMemo(() => expanded ? composition.colors.map((color, index) => ({ ...colorSpectrum(color.hex), id: color.id, name: color.name || `Color ${index + 1}` })) : [], [composition.colors, expanded]);
  return <>
    <div className="composition-actions color-composition-actions" role="group" aria-label="Composition actions">
      <div className="color-composition-actions__tools">{children}</div>
      <div className="color-composition-actions__advanced">
    <Button className="composition-action color-spectrum__toggle" aria-label="Advanced" title="Advanced colors" aria-expanded={expanded} aria-controls={id} onClick={() => { setExpanded(previous => !previous); setPreview(null); setFeedback(null); }}
      leadingIcon={<SlidersVertical size={20} aria-hidden="true" />} />
      </div>
    </div>
    {expanded && <div className="color-spectrum"><section id={id} aria-label="Extended palette" className="color-spectrum__content">
      <header className="color-spectrum__heading"><h2>Shades</h2><p>· Original color</p></header>
      {families.map(family => {
        const shadePreview = preview?.colorId === family.id ? family.shades.find(shade => shade.step === preview.step) : undefined;
        const copied = shadePreview && feedback?.hex === shadePreview.hex ? feedback.copied : undefined;
        return <section key={family.id} className="color-spectrum__family" aria-label={`${family.name} shades`}
          onPointerLeave={() => setPreview(current => current?.colorId === family.id ? null : current)}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPreview(current => current?.colorId === family.id ? null : current); }}
          onKeyDown={event => { if (event.key === "Escape" && preview) {
            event.stopPropagation();
            event.currentTarget.querySelector<HTMLButtonElement>(`[data-step="${preview.step}"]`)?.focus({ preventScroll: true });
            setPreview(null);
          } }}>
        <header className="color-spectrum__identity">
          <button type="button" className="color-spectrum__original" aria-label={`${family.name}, original ${family.original}`} title={`Original · ${family.original}`}
            onPointerEnter={event => { const target = originalShade(event.currentTarget); if (target && event.pointerType !== "touch") showShade(family.id, family.originalStep, target, true); }}
            onFocus={event => { const target = originalShade(event.currentTarget); if (target) showShade(family.id, family.originalStep, target, true); }}
            onClick={event => { originalShade(event.currentTarget)?.focus(); void copyHex(family.original); }}>
            <span style={{ backgroundColor: family.original }} aria-hidden="true" />
          </button>
          <h3>{family.name}</h3>
        </header>
        <div className="color-spectrum__shades" role="group" aria-label={`${family.name} generated shades`}>
          {family.shades.map(shade => <button key={shade.step} type="button" className="color-spectrum__shade"
            data-step={shade.step} data-original={shade.original} aria-label={`${family.name}, ${shade.step}, ${shade.hex}${shade.original ? ", original" : ""}`} aria-describedby={preview?.colorId === family.id && preview.step === shade.step ? `${id}-preview` : undefined}
            onPointerEnter={event => { if (event.pointerType !== "touch") showShade(family.id, shade.step, event.currentTarget); }}
            onFocus={event => showShade(family.id, shade.step, event.currentTarget)}
            onClick={event => { showShade(family.id, shade.step, event.currentTarget); void copyHex(shade.hex); }}>
            <span className="color-spectrum__chip" style={{ backgroundColor: shade.hex }} aria-hidden="true" /><span>{shade.step}{shade.original ? " ·" : ""}</span>
          </button>)}
          {shadePreview && preview && <div id={`${id}-preview`} className="color-spectrum__preview" data-below={preview.below}
            style={{ left: `clamp(0px, ${preview.left}px, max(0px, calc(100% - 224px)))` }} aria-label="Color swatch preview">
            <div className="color-spectrum__preview-color" style={{ backgroundColor: shadePreview.hex }} aria-hidden="true" />
            <button type="button" className="color-spectrum__copy" aria-label={`Copy ${shadePreview.hex}`} onClick={() => { void copyHex(shadePreview.hex); }}>
              <span>{shadePreview.hex}</span>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            </button>
            <span className="color-spectrum__feedback" role="status">{copied === true ? "Copied" : copied === false ? "Couldn’t copy. Select the HEX to copy manually." : "Click to copy"}</span>
          </div>}
        </div>
      </section>;
      })}
    </section></div>}
  </>;
}
