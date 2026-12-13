import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, X, ChevronDown } from "lucide-react";
import { BUTTON_METRICS, buttonReferences, isSpacingReference, type ButtonSize, type ButtonVariant } from "../domain/buttons";
import { INTERACTION_STATES, type InteractionState } from "../domain/interactions";
import { COLOR_SPECTRUM_VERSION, colorSpectrum } from "../domain/colorSpectrum";
import { DESIGN_COLOR_ROLES, readDesignColorSettings, type DesignColorReference, type DesignColorRole, type DesignColorSettings } from "../domain/designColors";
import { previewContrast } from "../domain/designPreview";
import { resolveDesignSystem, type DesignSystemInputs } from "../domain/designSystem";
import { DesignColorRolePicker } from "./DesignColorRolePicker";
import { Button } from "./Button";
import { Select } from "./Select";
import "./design-inspector.css";

export function DesignButtonInspector({ floating = false, variant, size, state, sources, sourceNames, busy, onSizeChange, onStateChange, onChooseSource, onApply, onClose, onDirtyChange }: {
  floating?: boolean;
  variant: ButtonVariant; size: ButtonSize; state: InteractionState | "loading"; sources: DesignSystemInputs;
  sourceNames: Record<string, string>; busy: boolean;
  onSizeChange: (size: ButtonSize) => void; onStateChange: (state: InteractionState | "loading") => void;
  onChooseSource: (id: string) => void; onApply: (settings?: DesignColorSettings) => void; onClose: () => void; onDirtyChange: (dirty: boolean) => void;
}) {
  const id = useId(), heading = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<DesignColorSettings>(sources.colorSettings ?? { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} });
  const [openRole, setOpenRole] = useState<DesignColorRole | null>(null), [familyId, setFamilyId] = useState("");
  const system = resolveDesignSystem({ ...sources, colorSettings: draft }), colors = system.variants[variant];
  let validated: DesignColorSettings | undefined, issue = "";
  try { if (sources.composition) validated = readDesignColorSettings(draft, sources.composition); }
  catch { issue = "Choose available palette shades."; }
  const dirty = JSON.stringify(validated ?? draft) !== JSON.stringify(sources.colorSettings ?? { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} })
    && !(Object.keys(draft.roles).length === 0 && !sources.colorSettings);
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  useEffect(() => {
    setOpenRole(null); heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [variant]);
  const families = sources.composition?.colors.map((color, index) => ({ id: color.id, name: color.name || `Color ${index + 1}`, spectrum: colorSpectrum(color.hex) })) ?? [];
  const fillRole = variant === "primary" ? "accent" : variant === "secondary" ? "secondary" : undefined;
  const textRole = variant === "primary" ? "onAccent" : variant === "secondary" ? "onSecondary" : "actionText";
  const hoverRole = variant === "primary" ? "hover" : variant === "secondary" ? "secondaryHover" : undefined;
  const activeRole = variant === "primary" ? "active" : variant === "secondary" ? "secondaryActive" : undefined;
  const pairs = [["Text", colors.background === "transparent" ? system.colors.background : colors.background], ["Hover", colors.hover], ["Pressed", colors.active]] as const;
  const lowContrast = pairs.flatMap(([label, background]) => previewContrast(colors.foreground, background) < 4.5 ? [`${label} ${previewContrast(colors.foreground, background).toFixed(2)}:1`] : []);
  function mapRole(role: DesignColorRole, reference?: DesignColorReference) {
    const roles = { ...draft.roles };
    if (reference) roles[role] = reference; else delete roles[role];
    setDraft({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles });
  }
  function picker(role: DesignColorRole, label: string, hex: string) {
    return <DesignColorRolePicker triggerId={`${id}-${role}`} label={label} hex={hex} reference={draft.roles[role]} roleDescription={`Design role: ${DESIGN_COLOR_ROLES.find(item => item.id === role)?.label}${role === "actionText" ? " · Outline, ghost and link" : ""}`} families={families}
      open={openRole === role} familyId={familyId} onFamilyChange={setFamilyId} onDismiss={() => setOpenRole(null)}
      onToggle={() => {
        const reference = draft.roles[role];
        if (reference && "colorId" in reference) setFamilyId(reference.colorId);
        setOpenRole(previous => previous === role ? null : role);
      }} onChange={reference => mapRole(role, reference)} />;
  }
  function sourceButton(key: string, label: string, fallback = "Default") {
    const name = sourceNames[key] || fallback;
    return <Button className="design-button-inspector__source" disabled={busy} title={`Choose ${label}: ${name}`} onClick={() => onChooseSource(key)}>
      <span>{label}</span><span className="design-button-inspector__source-value"><span>{name}</span><ChevronDown size={14} aria-hidden="true" /></span>
    </Button>;
  }
  const references = sources.buttons ? buttonReferences(sources.buttons.values).sizes[size] : undefined;
  return <section className="design-button-inspector" aria-label="Button inspector" onKeyDown={event => {
    if (event.key === "Escape" && !openRole) { event.preventDefault(); event.stopPropagation(); onClose(); }
  }}>
    <header className="design-button-inspector__heading">
      <Button className="composition-action" aria-label={floating ? "Close inspector" : "Back to ingredients"} title={floating ? "Close inspector" : "Back to ingredients"} onClick={onClose}
        leadingIcon={floating ? <X size={20} aria-hidden="true" /> : <ArrowLeft size={20} aria-hidden="true" />} />
      <h2 tabIndex={-1} ref={heading}>{variant[0].toUpperCase() + variant.slice(1)} button</h2>
    </header>
    <p className="design-button-inspector__hint" title={`Changes apply to all ${variant} buttons.`}>Shared button style</p>
    <div className="design-button-inspector__section design-button-inspector__preview">
      <h3>Preview</h3>
      <label className="buttons-editor__field">Size
        <Select aria-label="Inspector button size" value={size} onChange={event => onSizeChange(event.target.value as ButtonSize)}>
          {system.buttonOptions.sizes.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </Select>
      </label>
      <label className="buttons-editor__field">State
        <Select aria-label="Inspector button state" value={state} onChange={event => onStateChange(event.target.value as InteractionState | "loading")}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}<option value="loading">Loading</option>
        </Select>
      </label>
    </div>
    <div className="design-button-inspector__section">
      <h3>Color</h3>
      {sourceButton("color", "Palette", "Choose a palette")}
      {sources.composition ? <>
        {fillRole ? picker(fillRole, "Fill", colors.background) : <div className="design-button-inspector__row"><span>Fill</span><span>Transparent</span></div>}
        {picker(textRole, "Text", colors.foreground)}
        {variant === "outline" && picker("border", "Border", system.borders.color)}
        <details>
          <summary>State colors<ChevronDown size={14} aria-hidden="true" /></summary>
          {hoverRole ? picker(hoverRole, "Hover", colors.hover) : <p className="design-button-inspector__hint">Hover and pressed follow the text color and button state settings.</p>}
          {activeRole && picker(activeRole, "Pressed", colors.active)}
          {picker("focus", "Focus ring", system.interactions.focus)}
        </details>
        {!!lowContrast.length && <p className="design-color-contrast" role="status">Low contrast · {lowContrast.join(" · ")}</p>}
      </> : <p className="design-button-inspector__hint">Choose a palette to assign colors.</p>}
    </div>
    <div className="design-button-inspector__section">
      <h3>Geometry</h3>
      {sourceButton("buttons", "Family", "Choose a button family")}
      <dl className="design-button-inspector__metrics">
        {BUTTON_METRICS.map(metric => {
          const reference = references?.[metric.id];
          const token = reference && isSpacingReference(reference) ? system.spacingSource?.values[reference] : reference;
          return <div key={metric.id}><dt>{metric.label}</dt><dd title={reference}>
            <span className="design-button-inspector__token">{token && !token.endsWith("px") ? token : ""}</span>
            <span className="design-button-inspector__number">{system.missingButtonTokens.length ? "Unavailable" : `${system.buttonSizes[size][metric.id]}px`}</span>
          </dd></div>;
        })}
      </dl>
    </div>
    <details className="design-button-inspector__sources">
      <summary><h3>Sources</h3><ChevronDown size={14} aria-hidden="true" /></summary>
      {[["sizing", "Size & Space"], ["type", "Typeface"], ["radii", "Radii"], ["borders", "Borders"]].map(([key, label]) =>
        <div key={key}>{sourceButton(key, label)}</div>)}
    </details>
    {issue && <p role="alert">{issue}</p>}
    {dirty && <footer className="account-dialog__actions">
      <Button disabled={busy} onClick={() => { setDraft(sources.colorSettings ?? { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} }); setOpenRole(null); }}>Cancel</Button>
      <Button variant="primary" disabled={busy || !!issue || !sources.composition} onClick={() => onApply(validated)}>Apply</Button>
    </footer>}
  </section>;
}
