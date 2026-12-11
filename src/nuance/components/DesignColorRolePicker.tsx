import { useId, useRef, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import type { colorSpectrum } from "../domain/colorSpectrum";
import type { DesignColorReference } from "../domain/designColors";
import { Button } from "./Button";

export interface DesignColorFamily { id: string; name: string; spectrum: ReturnType<typeof colorSpectrum> }

/** One inline visual picker replaces the long list of every family and HEX value. */
export function DesignColorRolePicker({ triggerId, label, hex, reference, roleDescription, families, open, familyId, onToggle, onFamilyChange, onChange, onDismiss }: {
  roleDescription?: string; triggerId: string; label: string; hex: string; reference?: DesignColorReference; families: readonly DesignColorFamily[];
  open: boolean; familyId: string; onToggle: () => void; onFamilyChange: (id: string) => void;
  onChange: (reference?: DesignColorReference) => void; onDismiss: () => void;
}) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null);
  const source = reference && "colorId" in reference ? families.find(family => family.id === reference.colorId) : undefined;
  const family = families.find(item => item.id === familyId) ?? families[0];
  const step = reference && "step" in reference ? reference.step === "original" ? source?.spectrum.originalStep : reference.step : undefined;
  const name = !reference ? "Automatic" : "fixed" in reference ? reference.fixed === "#FFFFFF" ? "White" : "Black" : source?.name ?? "Unavailable";
  const original = !!source && step === source.spectrum.originalStep;
  const description = `${roleDescription ? `${roleDescription} · ` : ""}${name}${step ? ` · ${step}` : ""}${original ? " · Original" : ""} · ${hex}`;
  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const index = buttons.findIndex(button => button === document.activeElement);
    if (index < 0 || !buttons.length) return;
    event.preventDefault(); event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : (index + (event.key === "ArrowLeft" ? -1 : 1) + buttons.length) % buttons.length;
    buttons[next].focus({ preventScroll: true });
  }
  function dismiss() { onDismiss(); trigger.current?.focus({ preventScroll: true }); }
  function choose(value?: DesignColorReference) { onChange(value); dismiss(); }
  return <div className="design-color-role" onKeyDown={event => {
    if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); dismiss(); }
  }}>
    <button id={triggerId} ref={trigger} type="button" className="design-color-role__trigger" aria-label={label} aria-description={description}
      aria-expanded={open} aria-controls={open ? `${id}-picker` : undefined} title={description} onClick={onToggle}>
      <span>{label}</span>
      <span className="design-color-role__value" aria-hidden="true">
        <span className="design-color-role__chip" style={{ backgroundColor: hex }} aria-hidden="true" />
        {!source && <span className="design-color-role__name">{reference ? name : "Auto"}</span>}
        {step && <span>{step}{original ? " ·" : ""}</span>}<ChevronDown size={14} aria-hidden="true" />
      </span>
    </button>
    {open && <div id={`${id}-picker`} className="design-color-picker" role="group" aria-label={`${label} color options`}>
      <div className="design-color-picker__families" role="group" aria-label="Color families" onKeyDown={moveFocus}>
        {families.map(item => <button key={item.id} type="button" className="design-color-picker__family" data-color-id={item.id} aria-label={item.name} title={item.name}
          aria-pressed={family?.id === item.id} onClick={() => onFamilyChange(item.id)}>
          <span style={{ backgroundColor: item.spectrum.original }} aria-hidden="true" />
        </button>)}
      </div>
      {family && <>
        <div className="design-color-picker__tones" role="group" aria-label={`${family.name} shades`} onKeyDown={moveFocus}>
          {family.spectrum.shades.map(shade => <button key={shade.step} type="button" className="design-color-picker__tone" data-step={shade.step}
            data-original={shade.original} aria-label={`${shade.step}${shade.original ? ", original" : ""}, ${shade.hex}`}
            aria-pressed={source?.id === family.id && step === shade.step} title={`${shade.step}${shade.original ? " · Original" : ""} · ${shade.hex}`}
            onClick={() => choose({ colorId: family.id, step: shade.original ? "original" : shade.step })}>
            <span style={{ backgroundColor: shade.hex }} aria-hidden="true" /><span>{shade.step}{shade.original ? " ·" : ""}</span>
          </button>)}
        </div>
      </>}
      <div className="design-color-picker__defaults" role="group" aria-label="Default colors">
        <Button aria-label="Automatic" title="Automatic" aria-pressed={!reference} onClick={() => choose()}>Auto</Button>
        {(["#FFFFFF", "#000000"] as const).map(fixed => <button key={fixed} type="button" className="design-color-picker__family"
          aria-label={fixed === "#FFFFFF" ? "White" : "Black"} title={fixed === "#FFFFFF" ? "White" : "Black"}
          aria-pressed={!!reference && "fixed" in reference && reference.fixed === fixed} onClick={() => choose({ fixed })}>
          <span style={{ backgroundColor: fixed }} aria-hidden="true" />
        </button>)}
      </div>
    </div>}
  </div>;
}
