import type { ReactNode } from "react";
import type { SizingStudy } from "../../domain/formStudies";
import { resolveSizingAliases } from "../../domain/sizingAliases";
import { Button } from "../Button";
import { EmptyState } from "../EmptyState";
import "./sizing-alias.css";

/** Shared sizing-source picker, role mappings and validation for dependent Form tools. */
export function SizingAliasEditor<K extends string>({ value, onChange, studies, sourceId, onSourceChange, onCreateSizing, roles, kind, description, renderPreview, fixedOptions = [], requiresSource = true, extraControls }: {
  value: Record<K, string>; onChange: (value: Record<K, string>) => void; studies: readonly SizingStudy[];
  sourceId: string; onSourceChange: (id: string) => void; onCreateSizing: () => void;
  roles: readonly { id: K; label: string }[]; kind: "Spacing" | "Radii" | "Borders"; description: string;
  requiresSource?: boolean; extraControls?: ReactNode;
  fixedOptions?: readonly { name: string; value: number; label?: string }[];
  renderPreview: (values: Record<K, number>) => ReactNode;
}) {
  const source = studies.find(study => study.id === sourceId);
  const tokens: readonly { name: string; value: number; label?: string }[] = [...(source?.resolvedTokens ?? []), ...fixedOptions];
  const resolved = resolveSizingAliases(value, roles, tokens);
  if (!studies.length && requiresSource) return <EmptyState message={`Save a sizing study first, then use its tokens to build a ${kind.toLowerCase()} scheme.`}
    action={<Button onClick={onCreateSizing}>Create a sizing study</Button>} />;
  return <div className="sizing-alias-editor">
    <div className="sizing-alias-editor__controls">
      <label className="sizing-alias-editor__source">Preview with sizing study
        <select aria-label="Preview with sizing study" value={source?.id ?? ""} onChange={event => onSourceChange(event.target.value)}>
          <option value="" disabled={requiresSource}>{requiresSource ? "Choose a sizing study…" : "None · fixed values"}</option>
          {studies.map(study => <option key={study.id} value={study.id}>{study.name}</option>)}
        </select>
      </label>
      <p>{description}</p>
      {!studies.length && !requiresSource && <Button onClick={onCreateSizing}>Create a sizing study</Button>}
      {extraControls}
      {roles.map(role => <label key={role.id} className="sizing-alias-editor__mapping">
        <span>{role.label}<small>{role.id}</small></span>
        <select aria-label={role.id} disabled={!source && requiresSource} value={value[role.id]} onChange={event => onChange({ ...value, [role.id]: event.target.value })}>
          {!tokens.some(token => token.name === value[role.id]) && <option value={value[role.id]} disabled>{value[role.id]} — unavailable</option>}
          {tokens.map(token => <option key={token.name} value={token.name}>{token.label ?? `${token.name} · ${token.value}px`}</option>)}
        </select>
      </label>)}
      {!source && requiresSource ? <p role="status">Choose a sizing study to preview these mappings.</p> : resolved.missing.length > 0 && <p role="alert">{source ? `This scale has no ${resolved.missing.join(", ")}. Choose another scale or remap those tokens.` : `Choose a sizing study to resolve ${resolved.missing.join(", ")}, or use fixed values.`}</p>}
    </div>
    <section className="sizing-alias-editor__preview" aria-label={`${kind} preview`}>
      <h3>{kind} preview</h3>
      {resolved.values ? renderPreview(resolved.values) : <p>The preview appears when every mapping is available in the selected scale.</p>}
    </section>
  </div>;
}
