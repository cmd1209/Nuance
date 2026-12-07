import { Select } from "../Select";
import { useId, useState, type CSSProperties } from "react";
import { INTERACTION_CONTROLS, INTERACTION_STATES, type InteractionConfiguration, type InteractionState } from "../../domain/interactions";
import { interactionVariables, previewColors, previewInteractions } from "../../domain/designPreview";
import "./interaction-states.css";

export function InteractionStatesEditor({ value, onChange }: { value: InteractionConfiguration; onChange: (value: InteractionConfiguration) => void }) {
  const id = useId();
  const [state, setState] = useState<InteractionState>("default");
  const colors = previewColors();
  const style = { ...interactionVariables(previewInteractions(undefined, undefined, value)),
    "--interaction-sample-bg": colors.background, "--interaction-sample-accent": colors.accent, "--interaction-sample-ink": colors.accentInk } as CSSProperties;
  return <div className="interaction-editor">
    <div className="interaction-editor__controls">
      {INTERACTION_CONTROLS.map(control => <label key={control.key} className="interaction-editor__field" htmlFor={`${id}-${control.key}`}>
        <span>{control.label}</span>
        <input id={`${id}-${control.key}`} aria-label={control.label} type="range" min={control.min} max={control.max} step="1" value={value[control.key]}
          onChange={event => onChange({ ...value, [control.key]: Number(event.target.value) })} />
        <output htmlFor={`${id}-${control.key}`}>{value[control.key]}{control.unit}</output>
      </label>)}
      <p className="interaction-editor__hint">Colors follow your design palette.</p>
    </div>
    <div className="interaction-editor__preview">
      <label htmlFor={`${id}-state`} className="interaction-editor__state">State
        <Select id={`${id}-state`} aria-label="Sample state" value={state} onChange={event => setState(event.target.value as InteractionState)}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </Select>
      </label>
      <div className="interaction-sample interaction-enabled" data-state={state} style={style} role="region" aria-label="Interaction sample">
        <button type="button" className="interaction-sample__button state-control" disabled={state === "disabled"}>Continue</button>
      </div>
    </div>
  </div>;
}
