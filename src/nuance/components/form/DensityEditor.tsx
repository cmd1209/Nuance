import { DENSITY_OPTIONS, type DensityConfiguration } from "../../domain/density";
import { resolveDesignSystem } from "../../domain/designSystem";
import type { SizingStudy } from "../../domain/formStudies";
import { SPACING_ROLES } from "../../domain/spacing";
import { DesignPreviewSurface } from "../DesignPreview";
import { Select } from "../Select";
import { Button } from "../Button";
import "./density.css";

export function DensityEditor({ value, onChange, studies, sourceId, onSourceChange }: {
  value: DensityConfiguration; onChange: (value: DensityConfiguration) => void;
  studies: readonly SizingStudy[]; sourceId: string; onSourceChange: (id: string) => void;
}) {
  const sizing = studies.find(study => study.id === sourceId);
  const system = resolveDesignSystem({ sizing, density: value.preset });
  const dimensions = [system.spacing.small, system.spacing.gap, system.spacing.layout, system.spacing.padding, system.spacing.section];
  return <div className="interface-editor density-editor">
    <p>Adjust the room between content and around containers.</p>
    <div className="density-editor__options interface-choices" role="group" aria-label="Density presets">
      {DENSITY_OPTIONS.map(option => {
        const description = option.value === "compact" ? "One scale step tighter" : option.value === "spacious" ? "One scale step roomier" : "Your current spacing assignments";
        return <Button key={option.value} aria-pressed={value.preset === option.value} title={description}
          aria-label={`${option.label} ${description}`} onClick={() => onChange({ preset: option.value })}>{option.label}</Button>;
      })}
    </div>
    <label className="interface-field">Preview Size & Space
      <Select aria-label="Density preview Size & Space" value={sizing?.id ?? ""} onChange={event => onSourceChange(event.target.value)}>
        <option value="">Default preview spacing</option>
        {studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
      </Select>
    </label>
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
    <details className="interface-details">
      <summary>How density works</summary>
      <p className="interface-hint">Compact moves spacing one scale step down; Spacious moves it one step up. Comfortable uses your current assignments. The saved preset follows Size & Space in Design. Typography and button sizes stay independent.</p>
    </details>
  </div>;
}
