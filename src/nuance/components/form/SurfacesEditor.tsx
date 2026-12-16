import { ArrowRight } from "lucide-react";
import { RangeField } from "../RangeField";
import { SURFACE_CONTROLS, SURFACE_SLOTS, SURFACE_VARIANTS, type SurfaceVariant, type SurfacesConfiguration } from "../../domain/surfaces";
import { Select } from "../Select";
import { StudyButton, StudyButtonProvider } from "./StudyButton";
import { StudySurface } from "./StudySurface";
import "./interaction-states.css";

export function SurfacesEditor({ value, onChange }: { value: SurfacesConfiguration; onChange: (value: SurfacesConfiguration) => void }) {
  return <div className="interface-editor surfaces-editor">
    <p className="surfaces-editor__intro">Give sections and containers their own character. Background, text and borders adapt together to your design palette.</p>
    <div className="surfaces-editor__controls">
      <div className="surfaces-editor__section" role="group" aria-label="Surface appearance">
        {SURFACE_CONTROLS.map(control => <RangeField key={control.key} label={control.label} min={control.min} max={control.max}
          value={value[control.key]} unit="%" onChange={next => onChange({ ...value, [control.key]: next })} />)}
        <p className="interface-hint">Colors follow the palette in Design. Radius and border widths follow their existing foundations.</p>
      </div>
      <div className="surfaces-editor__section" role="group" aria-label="Section surfaces">
        {SURFACE_SLOTS.map(slot => <label key={slot.id} className="interface-field">{slot.label}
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
