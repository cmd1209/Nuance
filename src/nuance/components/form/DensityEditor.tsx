import { DENSITY_OPTIONS, type DensityConfiguration } from "../../domain/density";
import { resolveDesignSystem } from "../../domain/designSystem";
import type { SizingStudy } from "../../domain/formStudies";
import { SPACING_ROLES } from "../../domain/spacing";
import { DesignPreviewSurface } from "../DesignPreview";
import { Select } from "../Select";
import "./density.css";

export function DensityEditor({ value, onChange, studies, sourceId, onSourceChange }: {
  value: DensityConfiguration; onChange: (value: DensityConfiguration) => void;
  studies: readonly SizingStudy[]; sourceId: string; onSourceChange: (id: string) => void;
}) {
  const sizing = studies.find(study => study.id === sourceId);
  const system = resolveDesignSystem({ sizing, density: value.preset });
  const dimensions = [system.spacing.small, system.spacing.gap, system.spacing.layout, system.spacing.padding, system.spacing.section];
  return <div className="density-editor">
    <p>Choose how much room your layout gives its content. Density adjusts gaps and container padding using the Size & Space scale selected in Design.</p>
    <div className="density-editor__options" role="group" aria-label="Density presets">
      {DENSITY_OPTIONS.map(option => <button type="button" key={option.value} aria-pressed={value.preset === option.value}
        onClick={() => onChange({ preset: option.value })}>
        <strong>{option.label}</strong>
        <span>{option.value === "compact" ? "One scale step tighter" : option.value === "spacious" ? "One scale step roomier" : "Your current spacing assignments"}</span>
      </button>)}
    </div>
    <label className="buttons-editor__field">Preview Size & Space
      <Select aria-label="Density preview Size & Space" value={sizing?.id ?? ""} onChange={event => onSourceChange(event.target.value)}>
        <option value="">Default preview spacing</option>
        {studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
      </Select>
    </label>
    <p className="interaction-editor__hint">The scheme saves your density preset. It follows the scale you choose in Design. Typography and button sizes stay independent.</p>
    <div className="density-editor__content">
      <dl className="density-editor__tokens" aria-label="Resolved density spacing">
        {SPACING_ROLES.map((role, index) => <div key={role.id}><dt>{role.label}</dt>
          <dd>{system.layoutSpacingReferences?.[role.id] && <span>{system.layoutSpacingReferences[role.id]} · </span>}{dimensions[index]}px</dd></div>)}
      </dl>
      <DesignPreviewSurface density={value.preset} sizing={sizing} active template="dashboard">
        <section className="density-editor__sample" aria-label="Density preview">
          <header><h3>Your workspace</h3><p>A little room for what matters.</p></header>
          <div className="density-editor__cards">
            {[["Brand refresh", "Creative direction and identity"], ["Website launch", "A new home for good ideas"]].map(([title, detail]) =>
              <article key={title}><h3>{title}</h3><p>{detail}</p><span>In progress</span></article>)}
          </div>
        </section>
      </DesignPreviewSurface>
    </div>
  </div>;
}
