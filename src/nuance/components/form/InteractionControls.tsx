import { useId } from "react";
import { INTERACTION_CONTROLS, type InteractionConfiguration } from "../../domain/interactions";

export function InteractionControls({ value, onChange }: { value: InteractionConfiguration; onChange: (value: InteractionConfiguration) => void }) {
  const id = useId();
  return <div className="interaction-editor__controls">
    {INTERACTION_CONTROLS.map(control => <label key={control.key} className="interaction-editor__field" htmlFor={`${id}-${control.key}`}>
      <span>{control.label}</span>
      <input id={`${id}-${control.key}`} aria-label={control.label} type="range" min={control.min} max={control.max} step="1" value={value[control.key]}
        onChange={event => onChange({ ...value, [control.key]: Number(event.target.value) })} />
      <output htmlFor={`${id}-${control.key}`}>{value[control.key]}{control.unit}</output>
    </label>)}
  </div>;
}
