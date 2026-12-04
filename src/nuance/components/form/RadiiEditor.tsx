import type { CSSProperties } from "react";
import type { SizingStudy } from "../../domain/formStudies";
import { RADII_ROLES, RADII_FIXED_TOKENS, type RadiiConfiguration } from "../../domain/radii";
import { SizingAliasEditor } from "./SizingAliasEditor";
import "./radii.css";

export function RadiiEditor({ value, onChange, studies, sourceId, onSourceChange, onCreateSizing }: {
  value: RadiiConfiguration; onChange: (value: RadiiConfiguration) => void; studies: readonly SizingStudy[];
  sourceId: string; onSourceChange: (id: string) => void; onCreateSizing: () => void;
}) {
  return <SizingAliasEditor value={value} onChange={onChange} studies={studies} sourceId={sourceId} onSourceChange={onSourceChange} onCreateSizing={onCreateSizing}
    roles={RADII_ROLES} fixedOptions={RADII_FIXED_TOKENS} kind="Radii" description="Map corners to sizing tokens. In Design, these mappings use the sizing study selected there. Choose size-0 for square corners or Pill for fully rounded corners."
    renderPreview={values => <div className="radii-example" style={Object.fromEntries(RADII_ROLES.map(({ id }) => [`--${id}`, `${values[id]}px`])) as CSSProperties}>
      <div className="radii-example__panel">
        <h3>Panel corners</h3>
        <div className="radii-example__card">
          <h3>Card corners</h3>
          <p>Bring your ideas into shape.</p>
          <span className="radii-example__control">Control corners</span>
        </div>
      </div>
      <p>Controls · {values["radius-size-01"]}px / Cards · {values["radius-size-02"]}px / Panels · {values["radius-size-03"]}px</p>
    </div>} />;
}
