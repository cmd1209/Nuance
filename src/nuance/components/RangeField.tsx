import { useId } from "react";

/** A labeled slider and live value, shared by the component editors. */
export function RangeField({ label, name = label, value, min, max, step = 1, unit = "", onChange }: {
  label: string; name?: string; value: number; min: number; max: number; step?: number; unit?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return <label className="interface-range" htmlFor={id}>
    <span>{label}</span>
    <input id={id} aria-label={name} type="range" min={min} max={max} step={step} value={value}
      onChange={event => onChange(event.target.valueAsNumber)} />
    <output htmlFor={id}>{value}{unit}</output>
  </label>;
}
