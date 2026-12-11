import { Button } from "../Button";
import { spacingForSizing } from "../../domain/formStudies";
import { Select } from "../Select";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Plus, RotateCcw, SlidersVertical } from "lucide-react";
import { BUTTON_METRICS, BUTTON_SPACING, buttonOptions, resolveButtons, buttonReferences, isButtonSpacingMetric, isSpacingReference, type ButtonMetric, type ButtonSize, type ButtonVariant, type ButtonsConfiguration } from "../../domain/buttons";
import { createInteractionConfiguration, INTERACTION_STATES, type InteractionState } from "../../domain/interactions";
import type { SizingStudy } from "../../domain/formStudies";
import { InteractionControls } from "./InteractionControls";
import { previewColors } from "../../domain/designPreview";
import { StudyButton, StudyButtonProvider } from "./StudyButton";
import "./interaction-states.css";

export function ButtonsEditor({ value, onChange, studies, sourceId, onSourceChange, onValidityChange, dimensionSize }: {
  value: ButtonsConfiguration; onChange: (value: ButtonsConfiguration) => void; studies: SizingStudy[];
  onValidityChange: (valid: boolean) => void;
  sourceId: string; onSourceChange: (id: string) => void;
  dimensionSize?: ButtonSize;
}) {
  const id = useId();
  const options = buttonOptions(value);
  const [selectedSize, setSize] = useState<ButtonSize>("medium");
  const size = dimensionSize ?? (options.sizes.includes(selectedSize) ? selectedSize : options.sizes[0]);
  const [selectedVariant, setVariant] = useState<ButtonVariant>("primary");
  const variant = dimensionSize ? "primary" : options.variants.includes(selectedVariant) ? selectedVariant : options.variants[0];
  const [state, setState] = useState<InteractionState | "loading">("default");
  const [selectedIcon, setIcon] = useState("none");
  const icon = dimensionSize ? "none" : options.icons.find(item => item === selectedIcon) ?? "none";
  const sizing = studies.find(study => study.id === sourceId);
  const spacing = spacingForSizing(sizing);
  const resolved = resolveButtons(value, sizing?.resolvedTokens ?? [], spacing?.values);
  const missing = resolved.missing;
  const focusField = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (focusField.current) { document.getElementById(focusField.current)?.focus(); focusField.current = null; }
  });
  const references = buttonReferences(value);
  const [pixelDrafts, setPixelDrafts] = useState<Record<string, string>>({});
  const validPixels = (key: string, input: string) => input.trim() !== "" && Number.isInteger(Number(input)) && Number(input) >= (key.endsWith(":fontSize") ? 1 : 0) && Number(input) <= 4096;
  const valid = Object.entries(pixelDrafts).every(([key, input]) => validPixels(key, input));
  useLayoutEffect(() => { onValidityChange(valid); }, [valid, onValidityChange]);
  function updateMetric(metric: ButtonMetric, reference: string) {
    onChange({ ...references, sizes: { ...references.sizes, [size]: { ...references.sizes[size], [metric]: reference } } });
  }
  function clearDraft(key: string) {
    setPixelDrafts(previous => { const next = { ...previous }; delete next[key]; return next; });
  }
  const colors = previewColors();
  return <div className="interaction-editor">
    <div className="interaction-editor__controls">
      {!dimensionSize && <label className="buttons-editor__field" htmlFor={`${id}-size`}>Size
        <Select id={`${id}-size`} aria-label="Button size" value={size} onChange={event => setSize(event.target.value as ButtonSize)}>
          {options.sizes.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </Select>
      </label>}
      <label className="buttons-editor__field">Size & Space
        <Select aria-label="Button Size & Space" value={sourceId} disabled={!studies.length} onChange={event => onSourceChange(event.target.value)}>
          <option value="">Choose Size & Space</option>
          {studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
        </Select>
      </label>
      {BUTTON_METRICS.filter(metric => !dimensionSize || metric.id !== "gap").map(metric => {
        const current = references.sizes[size][metric.id];
        const key = `${size}:${metric.id}`;
        const overridden = /px$/.test(current);
        const tokens = sizing?.resolvedTokens.filter(token => metric.id !== "fontSize" || token.value > 0) ?? [];
        const inherited = isButtonSpacingMetric(metric.id) ? BUTTON_SPACING[size][metric.id] : undefined;
        const inheritedToken = inherited && spacing?.values[inherited];
        const inheritedPixels = inheritedToken && sizing?.resolvedTokens.find(token => token.name === inheritedToken)?.value;
        const draft = pixelDrafts[key] ?? current.slice(0, -2);
        const invalid = overridden && !validPixels(key, draft);
        return <div key={metric.id} className="buttons-editor__field">
          <label htmlFor={`${id}-${metric.id}`}>{metric.label}</label>
          {overridden ? <div className="buttons-editor__pixels">
            <span className="buttons-editor__pixel-input">
              <input id={`${id}-${metric.id}`} aria-label={metric.label} type="number" min={metric.id === "fontSize" ? 1 : 0} max="4096" step="1" value={draft} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-pixel-error` : undefined}
                onChange={event => {
                  const input = event.target.value;
                  setPixelDrafts(previous => ({ ...previous, [key]: input }));
                  if (validPixels(key, input)) updateMetric(metric.id, `${Number(input)}px`);
                }} />
              <span aria-hidden="true">px</span>
            </span>
            <Button className="composition-action" aria-label={`Use token for ${metric.label.toLowerCase()}`} title="Use token" disabled={!tokens.length}
              onClick={() => {
                const target = Number(draft);
                const nearest = [...tokens].sort((a, b) => Math.abs(a.value - target) - Math.abs(b.value - target) || b.value - a.value)[0];
                focusField.current = `${id}-${metric.id}`;
                clearDraft(key); updateMetric(metric.id, inherited && spacing ? inherited : nearest.name);
              }} leadingIcon={<RotateCcw size={16} aria-hidden="true" />} />
          </div> : <Select id={`${id}-${metric.id}`} aria-label={metric.label} value={current} onChange={event => {
            if (event.target.value === "override") {
              focusField.current = `${id}-${metric.id}`;
              const pixels = resolved.values?.[size][metric.id] ?? (metric.id === "fontSize" ? 14 : 0);
              setPixelDrafts(previous => ({ ...previous, [key]: String(pixels) }));
              updateMetric(metric.id, `${pixels}px`);
            } else { clearDraft(key); updateMetric(metric.id, event.target.value); }
          }}>
            {inherited && spacing && <optgroup label="From spacing"><option value={inherited}>{inheritedToken} · {inheritedPixels ?? "—"}px</option></optgroup>}
            {isSpacingReference(current) && (!spacing || current !== inherited) && <option value={current}>{current} · unavailable</option>}
            {!isSpacingReference(current) && !tokens.some(token => token.name === current) && <option value={current}>{current} · unavailable</option>}
            {tokens.length > 0 && <optgroup label="Tokens">{tokens.map(token => <option key={token.name} value={token.name}>{token.name} · {token.value}px</option>)}</optgroup>}
            <option value="override">Override…</option>
          </Select>}
        </div>;
      })}
      {!dimensionSize && <details className="buttons-editor__advanced">
        <summary><SlidersVertical size={18} aria-hidden="true" />Advanced</summary>
        <div className="interaction-editor__controls">
          <details className="buttons-editor__states">
            <summary>States</summary>
            <div className="interaction-editor__controls" role="group" aria-label="Button state settings">
              <p className="interaction-editor__hint">Hover, pressed, focus, disabled and loading work automatically. Customize the shared behavior for this button family.</p>
              <InteractionControls value={value.states ?? createInteractionConfiguration()} onChange={states => onChange({ ...value, states })} />
              <Button onClick={() => onChange({ ...value, states: createInteractionConfiguration() })} leadingIcon={<RotateCcw size={14} aria-hidden="true" />}>Use default states</Button>
            </div>
          </details>
        </div>
      </details>}
      {!valid && <p id={`${id}-pixel-error`} role="alert">Use whole pixels from 0 to 4096; label size must be at least 1px.</p>}
      {!!missing.length && <p role="status">Choose Size & Space with {missing.join(", ")}, or override spacing.</p>}
    </div>
    <div className="interaction-editor__preview">
      {!dimensionSize && <><label className="buttons-editor__field">Variant
        <Select aria-label="Button variant" value={variant} onChange={event => setVariant(event.target.value as ButtonVariant)}>
          {options.variants.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </Select>
      </label>
      <label className="buttons-editor__field">State
        <Select aria-label="Button sample state" value={state} onChange={event => setState(event.target.value as InteractionState | "loading")}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}<option value="loading">Loading</option>
        </Select>
      </label>
      <label className="buttons-editor__field">Icon
        <Select aria-label="Button icon" value={icon} onChange={event => setIcon(event.target.value)}>
          {options.icons.map(item => <option key={item} value={item}>{({ none: "None", leading: "Leading", trailing: "Trailing", only: "Icon only" })[item]}</option>)}
        </Select>
      </label></>}
      <div className="buttons-editor__sample interaction-enabled" data-state={state} role="region" aria-label="Button sample" style={{ "--button-sample-bg": colors.background, "--button-sample-ink": colors.ink } as CSSProperties}>
        <StudyButtonProvider buttons={{ values: value }} spacing={spacing} sizing={sizing} size={size} loading={state === "loading"}>
          <StudyButton variant={variant} disabled={state === "disabled"} iconOnly={icon === "only"} label={icon === "only" ? "Add item" : undefined}>
            {icon === "only" ? <Plus /> : <>{icon === "leading" && <Plus />}{dimensionSize ? "Button" : "Continue"}{icon === "trailing" && <ArrowRight />}</>}
          </StudyButton>
        </StudyButtonProvider>
      </div>
    </div>
  </div>;
}
