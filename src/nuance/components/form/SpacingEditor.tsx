import type { CSSProperties } from "react";
import { Layers } from "lucide-react";
import type { SizingStudy } from "../../domain/formStudies";
import { SPACING_ROLES, type SpacingConfiguration } from "../../domain/spacing";
import { SizingAliasEditor } from "./SizingAliasEditor";
import "./spacing.css";

export function SpacingEditor({ value, onChange, studies, sourceId, onSourceChange, onCreateSizing }: {
  value: SpacingConfiguration; onChange: (value: SpacingConfiguration) => void; studies: readonly SizingStudy[];
  sourceId: string; onSourceChange: (id: string) => void; onCreateSizing: () => void;
}) {
  return <SizingAliasEditor value={value} onChange={onChange} studies={studies} sourceId={sourceId} onSourceChange={onSourceChange} onCreateSizing={onCreateSizing}
    roles={SPACING_ROLES} kind="Spacing" description="Map gaps and padding to sizing tokens. In Design, these mappings use the sizing study selected there."
    renderPreview={values => <div className="spacing-example" role="region" aria-label="Spacing sample" tabIndex={0}
      style={Object.fromEntries(SPACING_ROLES.map(({ id }) => [`--${id}`, `${values[id]}px`])) as CSSProperties}>
        {['Project overview', 'Recent activity'].map(title => <div className="spacing-example__card" key={title}>
          <h3>{title}</h3>
          {['A place for your ideas', 'Every detail in its place'].map(text => <div className="spacing-example__item" key={text}><Layers size={16} aria-hidden="true" /><span>{text}</span></div>)}
        </div>)}
    </div>} />;
}
