import type { CSSProperties } from "react";
import type { SizingStudy } from "../../domain/formStudies";
import { BORDER_ROLES, BORDER_FIXED_TOKENS, BORDER_STYLES, BORDER_COLOR_ROLES, type BordersConfiguration } from "../../domain/borders";
import { SizingAliasEditor } from "./SizingAliasEditor";
import "./borders.css";

export function BordersEditor({ value, onChange, studies, sourceId, onSourceChange, onCreateSizing }: {
  value: BordersConfiguration; onChange: (value: BordersConfiguration) => void; studies: readonly SizingStudy[];
  sourceId: string; onSourceChange: (id: string) => void; onCreateSizing: () => void;
}) {
  const colors = { subtle: "var(--color-border-subtle)", text: "var(--color-text-primary)", accent: "var(--color-action-primary)" };
  return <SizingAliasEditor value={value.widths} onChange={widths => onChange({ ...value, widths })} studies={studies} sourceId={sourceId} onSourceChange={onSourceChange} onCreateSizing={onCreateSizing}
    roles={BORDER_ROLES} kind="Borders" fixedOptions={BORDER_FIXED_TOKENS} requiresSource={false}
    description="Use sizing tokens or fixed 0, 1 and 2px widths. Color roles use the palette selected in Design."
    extraControls={<>
      <label className="sizing-alias-editor__mapping"><span>Line style</span>
        <select aria-label="Border style" value={value.style} onChange={event => onChange({ ...value, style: event.target.value as BordersConfiguration["style"] })}>
          {BORDER_STYLES.map(style => <option key={style} value={style}>{style[0].toUpperCase() + style.slice(1)}</option>)}
        </select>
      </label>
      <label className="sizing-alias-editor__mapping"><span>Color role</span>
        <select aria-label="Border color role" value={value.colorRole} onChange={event => onChange({ ...value, colorRole: event.target.value as BordersConfiguration["colorRole"] })}>
          {BORDER_COLOR_ROLES.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}
        </select>
      </label>
    </>}
    renderPreview={values => <div className="borders-example" role="region" aria-label="Borders sample" tabIndex={0}
      style={{ ...Object.fromEntries(BORDER_ROLES.map(({ id }) => [`--${id}`, `${values[id]}px`])), '--borders-style': value.style, '--borders-color': colors[value.colorRole] } as CSSProperties}>
      <div className="borders-example__panel"><h3>Panel borders</h3>
        <div className="borders-example__card"><h3>Card borders</h3><p>Give each element a clear edge.</p><span className="borders-example__control">Control borders</span></div>
      </div>
    </div>} />;
}
