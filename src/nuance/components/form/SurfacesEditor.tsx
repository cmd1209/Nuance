import { ArrowRight } from "lucide-react";
import { useId } from "react";
import { SURFACE_CONTROLS, SURFACE_SLOTS, SURFACE_VARIANTS, type SurfaceVariant, type SurfacesConfiguration } from "../../domain/surfaces";
import { Select } from "../Select";
import { StudyButton, StudyButtonProvider } from "./StudyButton";
import { StudySurface } from "./StudySurface";
import "./interaction-states.css";

export function SurfacesEditor({ value, onChange }: { value: SurfacesConfiguration; onChange: (value: SurfacesConfiguration) => void }) {
  const id = useId();
  return <div className="surfaces-editor">
    <p className="surfaces-editor__intro">Give sections and containers their own character. Background, text and borders adapt together to your design palette.</p>
    <div className="surfaces-editor__controls">
      <div className="surfaces-editor__section" role="group" aria-label="Surface appearance">
        {SURFACE_CONTROLS.map(control => <label key={control.key} htmlFor={`${id}-${control.key}`} className="interaction-editor__field">
          <span>{control.label}</span><input id={`${id}-${control.key}`} type="range" min={control.min} max={control.max} step="1" value={value[control.key]}
            onChange={event => onChange({ ...value, [control.key]: Number(event.target.value) })} /><output htmlFor={`${id}-${control.key}`}>{value[control.key]}%</output>
        </label>)}
        <p className="interaction-editor__hint">Colors follow the palette in Design. Radius and border widths follow their existing foundations.</p>
      </div>
      <div className="surfaces-editor__section" role="group" aria-label="Section surfaces">
        {SURFACE_SLOTS.map(slot => <label key={slot.id} className="buttons-editor__field">{slot.label}
          <Select aria-label={`${slot.label} surface`} value={value.assignments[slot.id]} onChange={event => onChange({ ...value, assignments: { ...value.assignments, [slot.id]: event.target.value as SurfaceVariant } })}>
            {SURFACE_VARIANTS.map(variant => <option key={variant} value={variant}>{variant[0].toUpperCase() + variant.slice(1)}</option>)}
          </Select>
        </label>)}
      </div>
    </div>
    <StudyButtonProvider surfaces={{ values: value }}>
      <div className="surfaces-editor__samples" aria-label="Surface variants">
        {SURFACE_VARIANTS.map(variant => <StudySurface key={variant} slot="hero" variant={variant} className="surfaces-editor__sample">
          <span>{variant}</span><h3>A space for good ideas.</h3><p>Thoughtful details make everything feel connected.</p>
          <StudyButton variant={variant === "accent" ? "outline" : "primary"} interactive={false}>Explore<ArrowRight aria-hidden="true" /></StudyButton>
        </StudySurface>)}
      </div>
    </StudyButtonProvider>
  </div>;
}
