import { RangeField } from "../RangeField";
import { INTERACTION_CONTROLS, type InteractionConfiguration } from "../../domain/interactions";

export function InteractionControls({ value, onChange }: { value: InteractionConfiguration; onChange: (value: InteractionConfiguration) => void }) {
  return <div className="interaction-editor__controls">
    {INTERACTION_CONTROLS.map(control => <RangeField key={control.key} label={control.label} min={control.min} max={control.max}
      value={value[control.key]} unit={control.unit} onChange={next => onChange({ ...value, [control.key]: next })} />)}
  </div>;
}
