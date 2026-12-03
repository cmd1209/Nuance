import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface DesignSelectOption { value: string; label: string; content: ReactNode }

/** Select-only combobox with rich palette/font options and a single keyboard tab stop. */
export function DesignSelect({ label, placeholder, value, options, onChange }: {
  label: string; placeholder: string; value: string | null; options: readonly DesignSelectOption[]; onChange: (value: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"above" | "below">("below");
  const [activeIndex, setActiveIndex] = useState(0);
  const search = useRef({ text: "", time: 0 });
  const selected = options.find(option => option.value === value);
  const optionKeys = options.map(option => option.value).join("|");
  const active = Math.max(0, Math.min(activeIndex, options.length - 1));
  useEffect(() => {
    setActiveIndex(Math.max(0, options.findIndex(option => option.value === value)));
    if (!options.length) setOpen(false);
  }, [value, optionKeys]);
  useLayoutEffect(() => {
    if (!open || !root.current) return;
    const bounds = root.current.getBoundingClientRect();
    const menuHeight = Math.min(320, window.innerHeight / 2, options.length * 52 + 8);
    setSide(window.innerHeight - bounds.bottom < menuHeight + 8 && bounds.top > window.innerHeight - bounds.bottom ? "above" : "below");
  }, [open, optionKeys]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);
  function openMenu() {
    if (!options.length) return;
    setActiveIndex(Math.max(0, options.findIndex(option => option.value === value)));
    setOpen(true);
  }
  function choose(index: number) {
    if (!options[index]) return;
    onChange(options[index].value);
    setOpen(false);
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!options.length) return;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
        : !open ? value ? Math.max(0, options.findIndex(option => option.value === value)) : event.key === "ArrowUp" ? options.length - 1 : 0
        : Math.max(0, Math.min(options.length - 1, active + (event.key === "ArrowUp" ? -1 : 1))));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(active); else openMenu();
    } else if (event.key === "Escape") {
      event.preventDefault(); setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      search.current = { text: now - search.current.time < 750 ? search.current.text + event.key.toLowerCase() : event.key.toLowerCase(), time: now };
      const index = options.findIndex(option => option.label.toLowerCase().includes(search.current.text));
      if (index >= 0) { setActiveIndex(index); setOpen(true); }
    }
  }
  return <div ref={root} className="design-select" data-side={side} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <span id={`${id}-value`} className="design-select__accessible-value">{selected?.label ?? placeholder}</span>
    <div className="design-select__trigger" role="combobox" tabIndex={options.length ? 0 : -1} aria-label={label} aria-describedby={`${id}-value`}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined}
      aria-activedescendant={open && options.length ? `${id}-option-${active}` : undefined}
      data-value={value ?? ""} aria-disabled={!options.length || undefined} onClick={() => { if (open) setOpen(false); else openMenu(); }} onKeyDown={navigate}>
      <span className="design-select__value">{selected ? selected.content : <span className="design-select__placeholder">{placeholder}</span>}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </div>
    {open && <div id={`${id}-list`} className="design-select__list" role="listbox" aria-label={label}>
      {options.map((option, index) => <div key={option.value} id={`${id}-option-${index}`} role="option" aria-label={option.label}
        aria-selected={value === option.value} className={`design-select__option${index === active ? " is-active" : ""}`}
        onMouseDown={event => event.preventDefault()} onMouseMove={() => setActiveIndex(index)} onClick={() => choose(index)}>
        <span className="design-select__value">{option.content}</span>
        {value === option.value && <Check size={16} aria-hidden="true" />}
      </div>)}
    </div>}
  </div>;
}
