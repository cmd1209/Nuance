import { useState, type ReactNode, type CSSProperties } from "react";
import { CONTAINER_WIDTHS, type GridsConfiguration, type ContainersConfiguration } from "../../domain/layoutSchemes";
import { SPACING_ROLES } from "../../domain/spacing";
import type { SizingStudy } from "../../domain/formStudies";
import { DesignPreviewSurface } from "../DesignPreview";
import { Select } from "../Select";
import "./layout-editors.css";

type SourceProps = { studies: readonly SizingStudy[]; sourceId: string; onSourceChange: (id: string) => void };
function SpacingOptions({ sizing }: { sizing?: SizingStudy }) {
  return <><optgroup label="Spacing roles — follow density">{SPACING_ROLES.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}</optgroup>
    {!!sizing && <optgroup label="Sizing tokens — exact values">{sizing.resolvedTokens.map(token => <option key={token.name} value={token.name}>{token.name} · {token.value}px</option>)}</optgroup>}</>;
}
function LayoutEditorFrame({ kind, description, studies, sourceId, onSourceChange, grids, containers, children }: SourceProps & {
  kind: "Grids" | "Containers"; description: string; grids?: GridsConfiguration; containers?: ContainersConfiguration; children: ReactNode;
}) {
  const [width, setWidth] = useState("wide");
  const sizing = studies.find(study => study.id === sourceId);
  return <div className="layout-editor">
    <p>{description}</p>
    <div className="layout-editor__controls">
      <label className="buttons-editor__field">Preview Size & Space
        <Select aria-label={`${kind} preview Size & Space`} value={sizing?.id ?? ""} onChange={event => onSourceChange(event.target.value)}>
          <option value="">Default preview spacing</option>{studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
        </Select>
      </label>
      {children}
    </div>
    <p className="interaction-editor__hint">Spacing roles follow your design’s density. Exact sizing tokens follow its Size & Space scale. The preview source is not saved with this scheme.</p>
    <label className="buttons-editor__field">Preview width
      <Select aria-label={`${kind} preview width`} value={width} onChange={event => setWidth(event.target.value)}>
        <option value="wide">Available width</option><option value="768">Up to 768px</option><option value="375">Up to 375px</option>
      </Select>
    </label>
    <div className="layout-editor__viewport" style={{ maxWidth: width === "wide" ? undefined : `${width}px` }}>
      <DesignPreviewSurface active template="landing" sizing={sizing} grids={grids ? { values: grids } : undefined} containers={containers ? { values: containers } : undefined}>
        <div className="layout-editor__sample" style={{ maxWidth: containers?.mode === "contained" ? containers.maxWidth : undefined, marginInline: containers?.alignment === "start" ? "0 auto" : "auto" } as CSSProperties}>
          <header><h3>Good work starts with a little structure.</h3><p>A place for every idea, with room to grow.</p></header>
          <div className="layout-editor__sample-cards">
            {["Brand direction", "Digital experiences", "Thoughtful details", "Creative partnerships", "Fresh perspectives", "Lasting impressions"].map((name, index) =>
              <article key={name}><span>0{index + 1}</span><h3>{name}</h3><p>Bring clarity to what comes next.</p></article>)}
          </div>
        </div>
      </DesignPreviewSurface>
    </div>
  </div>;
}
export function GridsEditor({ value, onChange, ...source }: SourceProps & { value: GridsConfiguration; onChange: (value: GridsConfiguration) => void }) {
  const sizing = source.studies.find(study => study.id === source.sourceId);
  const columnFields = [{ key: "columns", label: "Wide columns", max: 4 }, { key: "tabletColumns", label: "Medium columns", max: Math.min(3, value.columns) }, { key: "mobileColumns", label: "Narrow columns", max: Math.min(2, value.tabletColumns) }] as const;
  return <LayoutEditorFrame {...source} kind="Grids" description="Set the columns and gutters for repeating cards. Medium layouts use 800px and below; narrow layouts use 480px and below, measured inside the preview." grids={value}>
    {columnFields.map(field => <label key={field.key} className="buttons-editor__field">{field.label}
      <Select aria-label={`Grid ${field.label.toLowerCase()}`} value={value[field.key]} onChange={event => {
        const next = { ...value, [field.key]: Number(event.target.value) };
        next.tabletColumns = Math.min(next.tabletColumns, next.columns); next.mobileColumns = Math.min(next.mobileColumns, next.tabletColumns);
        onChange(next);
      }}>{Array.from({ length: field.max }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</Select>
    </label>)}
    <label className="buttons-editor__field">Gutter
      <Select aria-label="Grid gutter" value={value.gutter} onChange={event => onChange({ ...value, gutter: event.target.value })}>
        {!SPACING_ROLES.some(role => role.id === value.gutter) && !sizing?.resolvedTokens.some(token => token.name === value.gutter) && <option value={value.gutter}>{value.gutter} · unavailable in preview scale</option>}
        <SpacingOptions sizing={sizing} />
      </Select>
    </label>
  </LayoutEditorFrame>;
}
export function ContainersEditor({ value, onChange, ...source }: SourceProps & { value: ContainersConfiguration; onChange: (value: ContainersConfiguration) => void }) {
  const sizing = source.studies.find(study => study.id === source.sourceId);
  return <LayoutEditorFrame {...source} kind="Containers" description="Give page content a consistent width, alignment and side padding. Containers keep the same rules across headers, sections and footers. Side padding is capped at 10% of the available width on narrow screens." containers={value}>
    <label className="buttons-editor__field">Width
      <Select aria-label="Container width mode" value={value.mode} onChange={event => onChange({ ...value, mode: event.target.value as ContainersConfiguration["mode"] })}>
        <option value="contained">Contained</option><option value="fluid">Fluid</option>
      </Select>
    </label>
    <label className="buttons-editor__field">Maximum width
      <Select aria-label="Container maximum width" disabled={value.mode === "fluid"} value={value.maxWidth} onChange={event => onChange({ ...value, maxWidth: Number(event.target.value) })}>
        {CONTAINER_WIDTHS.map(width => <option key={width} value={width}>{width}px</option>)}
      </Select>
    </label>
    <label className="buttons-editor__field">Alignment
      <Select aria-label="Container alignment" disabled={value.mode === "fluid"} value={value.alignment} onChange={event => onChange({ ...value, alignment: event.target.value as ContainersConfiguration["alignment"] })}>
        <option value="center">Centered</option><option value="start">Start</option>
      </Select>
    </label>
    <label className="buttons-editor__field">Side padding
      <Select aria-label="Container side padding" value={value.padding} onChange={event => onChange({ ...value, padding: event.target.value })}>
        {!SPACING_ROLES.some(role => role.id === value.padding) && !sizing?.resolvedTokens.some(token => token.name === value.padding) && <option value={value.padding}>{value.padding} · unavailable in preview scale</option>}
        <SpacingOptions sizing={sizing} />
      </Select>
    </label>
  </LayoutEditorFrame>;
}
