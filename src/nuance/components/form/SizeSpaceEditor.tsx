import type { SizingConfiguration } from "../../domain/sizing";
import { spacingWithinSteps, type SpacingConfiguration } from "../../domain/spacing";
import { SizingEditor } from "./SizingEditor";

export function SizeSpaceEditor({ value, spacing, onChange, onSpacingChange, onValidityChange }: {
  value: SizingConfiguration; spacing: SpacingConfiguration; onChange: (value: SizingConfiguration) => void;
  onSpacingChange: (value: SpacingConfiguration) => void; onValidityChange: (valid: boolean) => void;
}) {
  return <SizingEditor value={value} onValidityChange={onValidityChange} onChange={next => {
    onSpacingChange(spacingWithinSteps(spacing, next.steps));
    onChange(next);
  }} />;
}
