import type { KeyboardEvent } from "react";

/** Shares Nuance's existing segmented-tab appearance and keyboard behavior. */
export function DesignTabs<T extends string>({ label, value, options, onChange, prefix, panelPrefix = prefix }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; prefix: string; panelPrefix?: string;
}) {
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = options.findIndex(option => option.value === value);
    const next = options[event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
      : (index + (event.key === "ArrowLeft" ? -1 : 1) + options.length) % options.length].value;
    onChange(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-view="${next}"]`)?.focus();
  }
  return <div className="section-navigation" role="tablist" aria-label={label} onKeyDown={navigate}>
    {options.map(option => <button key={option.value} type="button" role="tab" id={`${prefix}-${option.value}-tab`}
      aria-controls={`${panelPrefix}-${option.value}-panel`} data-view={option.value} aria-selected={value === option.value}
      tabIndex={value === option.value ? 0 : -1} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}
