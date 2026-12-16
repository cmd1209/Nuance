import { Select } from "./Select";
import { NumberInput } from "./NumberInput";
import { useId } from "react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { SizingStudy } from "../domain/formStudies";
import type { DesignTypography, TypographyRole, TypographyStyle } from "../domain/designTypography";
import { Button } from "./Button";

export function DesignTypographyAdvanced({ value, body, heading, sizing, onChange }: {
  value: DesignTypography; body?: SavedTypeface; heading?: SavedTypeface; sizing?: SizingStudy;
  onChange: (value: DesignTypography) => void;
}) {
  const id = useId();
  function update(role: TypographyRole, key: keyof TypographyStyle, next: number | string | undefined) {
    const style = { ...value[role], [key]: next };
    if (next === undefined) delete style[key];
    const result = { ...value, [role]: style };
    if (!Object.keys(style).length) delete result[role];
    onChange(result);
  }
  return <div className="design-type-advanced">
    {!sizing && <p>Choose Size & Space to use font-size tokens.</p>}
    <div className="design-type-advanced__roles">
      {(["headings", "body"] as const).map(role => {
        const font = role === "headings" ? heading : body;
        const style = value[role] ?? {};
        const tokens = sizing?.resolvedTokens.filter(token => token.value > 0) ?? [];
        return <fieldset key={role}>
          <legend>{role === "headings" ? "Headings" : "Body & UI"}</legend>
          <label htmlFor={`${id}-${role}-weight`}>Weight</label>
          <Select id={`${id}-${role}-weight`} value={style.weight ?? ""} disabled={!font}
            onChange={event => update(role, "weight", event.target.value ? Number(event.target.value) : undefined)}>
            <option value="">Default ({font?.selection.fontWeight ?? font?.typeface.loading.specimenWeight ?? "choose font"})</option>
            {font?.typeface.availableWeights.map(weight => <option key={weight} value={weight}>{weight}</option>)}
          </Select>
          <label htmlFor={`${id}-${role}-size`}>Font size</label>
          <Select id={`${id}-${role}-size`} value={style.sizeToken ?? ""}
            onChange={event => update(role, "sizeToken", event.target.value || undefined)}>
            <option value="">Default</option>
            {style.sizeToken && !tokens.some(token => token.name === style.sizeToken) && <option value={style.sizeToken}>{style.sizeToken} · unavailable</option>}
            {tokens.map(token => <option key={token.name} value={token.name}>{token.name} · {token.value}px</option>)}
          </Select>
          <label htmlFor={`${id}-${role}-height`}>Line height</label>
          <NumberInput id={`${id}-${role}-height`} aria-label="Line height (multiplier)" min="1" max="2.5" step="0.05" placeholder="Default" value={style.lineHeight ?? ""}
            onChange={event => update(role, "lineHeight", event.target.value === "" ? undefined : event.target.valueAsNumber)} />
          <label htmlFor={`${id}-${role}-tracking`}>Tracking (em)</label>
          <NumberInput id={`${id}-${role}-tracking`} aria-label="Letter spacing (em)" min="-0.1" max="0.2" step="0.005" placeholder="Default" value={style.letterSpacing ?? ""}
            onChange={event => update(role, "letterSpacing", event.target.value === "" ? undefined : event.target.valueAsNumber)} />
        </fieldset>;
      })}
    </div>
    <Button aria-label="Reset advanced options" onClick={() => onChange({})}>Reset</Button>
  </div>;
}
