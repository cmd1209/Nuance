import { Select } from "../Select";
import { useId, useState, type CSSProperties } from "react";
import { ArrowRight, Plus, SlidersVertical } from "lucide-react";
import { BUTTON_METRICS, BUTTON_SPACING, BUTTON_SIZES, BUTTON_VARIANTS, resolveButtons, type ButtonSize, type ButtonVariant, type ButtonsConfiguration } from "../../domain/buttons";
import { INTERACTION_STATES, type InteractionState } from "../../domain/interactions";
import type { InteractionStudy, SpacingStudy, SizingStudy } from "../../domain/formStudies";
import { previewColors } from "../../domain/designPreview";
import { StudyButton, StudyButtonProvider } from "./StudyButton";
import "./interaction-states.css";

const fixedValues = [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 64];
export function ButtonsEditor({ value, onChange, studies, sourceId, onSourceChange, spacingStudies, spacingId, onSpacingChange, interactions }: {
  value: ButtonsConfiguration; onChange: (value: ButtonsConfiguration) => void; studies: SizingStudy[];
  spacingStudies: SpacingStudy[]; spacingId: string; onSpacingChange: (id: string) => void;
  sourceId: string; onSourceChange: (id: string) => void; interactions: InteractionStudy[];
}) {
  const id = useId();
  const [size, setSize] = useState<ButtonSize>("medium");
  const [variant, setVariant] = useState<ButtonVariant>("primary");
  const [state, setState] = useState<InteractionState | "loading">("default");
  const [icon, setIcon] = useState("trailing");
  const [stateSource, setStateSource] = useState("");
  const sizing = studies.find(study => study.id === sourceId);
  const spacing = spacingStudies.find(study => study.id === spacingId);
  const resolved = resolveButtons(value, sizing?.resolvedTokens ?? [], spacing?.values);
  const missing = resolved.missing;
  function overrideSpacing(override: boolean) {
    if (!override) {
      if (!spacingId && spacingStudies[0]) onSpacingChange(spacingStudies[0].id);
      onChange({ ...value, spacing: true });
      return;
    }
    const sizes = structuredClone(value.sizes);
    if (resolved.values) for (const item of BUTTON_SIZES) {
      for (const metric of ["paddingX", "paddingY", "gap"] as const) sizes[item][metric] = `${resolved.values[item][metric]}px`;
    }
    onChange({ sizes });
  }
  const colors = previewColors();
  return <div className="interaction-editor">
    <div className="interaction-editor__controls">
      <label className="buttons-editor__field" htmlFor={`${id}-size`}>Size
        <Select id={`${id}-size`} aria-label="Button size" value={size} onChange={event => setSize(event.target.value as ButtonSize)}>
          {BUTTON_SIZES.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </Select>
      </label>
      {value.spacing && <label className="buttons-editor__field">Spacing
        <Select aria-label="Button spacing scheme" value={spacingId} onChange={event => onSpacingChange(event.target.value)}>
          {!spacing && <option value="">Choose spacing</option>}
          {spacingStudies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
        </Select>
      </label>}
      {BUTTON_METRICS.map(metric => {
        if (value.spacing && (metric.id === "paddingX" || metric.id === "paddingY" || metric.id === "gap")) {
          const role = BUTTON_SPACING[size][metric.id];
          const reference = spacing?.values[role];
          const pixels = resolved.values?.[size][metric.id];
          return <div key={metric.id} className="buttons-editor__field">
            <span>{metric.label}</span>
            <output className="buttons-editor__inherited" aria-label={metric.label} title={reference ? `${role} → ${reference}` : role}>
              {pixels === undefined ? "—" : `${pixels}px`}<small>{role}</small>
            </output>
          </div>;
        }
        const current = value.sizes[size][metric.id];
        const fixed = [...new Set([...fixedValues.filter(number => metric.id !== "fontSize" || number > 0).map(number => `${number}px`), ...(/px$/.test(current) ? [current] : [])])];
        return <label key={metric.id} className="buttons-editor__field" htmlFor={`${id}-${metric.id}`}>{metric.label}
          <Select id={`${id}-${metric.id}`} aria-label={metric.label} value={current} onChange={event => onChange({ ...value, sizes: { ...value.sizes, [size]: { ...value.sizes[size], [metric.id]: event.target.value } } })}>
            <optgroup label="Fixed">{fixed.map(reference => <option key={reference}>{reference}</option>)}</optgroup>
            {sizing && <optgroup label="Sizing tokens">{sizing.resolvedTokens.filter(token => metric.id !== "fontSize" || token.value > 0).map(token => <option key={token.name} value={token.name}>{token.name} · {token.value}px</option>)}</optgroup>}
            {/^size-/.test(current) && !sizing?.resolvedTokens.some(token => token.name === current && (metric.id !== "fontSize" || token.value > 0)) && <option value={current}>{current} · unavailable</option>}
          </Select>
        </label>;
      })}
      <details className="buttons-editor__advanced">
        <summary><SlidersVertical size={18} aria-hidden="true" />Advanced</summary>
        <div className="interaction-editor__controls">
          {(spacingStudies.length > 0 || value.spacing) && <label className="buttons-editor__override">
            <input type="checkbox" aria-label="Override spacing" checked={!value.spacing} onChange={event => overrideSpacing(event.target.checked)} />Override spacing
          </label>}
          <label className="buttons-editor__field">Sizing
            <Select aria-label="Button sizing study" value={sourceId} onChange={event => onSourceChange(event.target.value)}>
              <option value="">Fixed values</option>{studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
            </Select>
          </label>
          <label className="buttons-editor__field">States
            <Select aria-label="Button interaction study" value={stateSource} onChange={event => setStateSource(event.target.value)}>
              <option value="">Default</option>{interactions.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
            </Select>
          </label>
          <p className="interaction-editor__hint">Preview only. Design uses its own selections.</p>
        </div>
      </details>
      {!!missing.length && <p role="status">Choose spacing and sizing studies with {missing.join(", ")}, or override spacing.</p>}
    </div>
    <div className="interaction-editor__preview">
      <label className="buttons-editor__field">Variant
        <Select aria-label="Button variant" value={variant} onChange={event => setVariant(event.target.value as ButtonVariant)}>
          {BUTTON_VARIANTS.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </Select>
      </label>
      <label className="buttons-editor__field">State
        <Select aria-label="Button sample state" value={state} onChange={event => setState(event.target.value as InteractionState | "loading")}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}<option value="loading">Loading</option>
        </Select>
      </label>
      <label className="buttons-editor__field">Icon
        <Select aria-label="Button icon" value={icon} onChange={event => setIcon(event.target.value)}>
          <option value="none">None</option><option value="leading">Leading</option><option value="trailing">Trailing</option><option value="only">Icon only</option>
        </Select>
      </label>
      <div className="buttons-editor__sample interaction-enabled" data-state={state} role="region" aria-label="Button sample" style={{ "--button-sample-bg": colors.background, "--button-sample-ink": colors.ink } as CSSProperties}>
        <StudyButtonProvider buttons={{ values: value }} spacing={spacing} sizing={sizing} size={size} loading={state === "loading"} interactions={interactions.find(study => study.id === stateSource)}>
          <StudyButton variant={variant} disabled={state === "disabled"} iconOnly={icon === "only"} label={icon === "only" ? "Add item" : undefined}>
            {icon === "only" ? <Plus /> : <>{icon === "leading" && <Plus />}Continue{icon === "trailing" && <ArrowRight />}</>}
          </StudyButton>
        </StudyButtonProvider>
      </div>
    </div>
  </div>;
}
