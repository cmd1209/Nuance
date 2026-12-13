import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";

export function DesignToolbarMenu({ label, title = label, icon, children }: {
  label: string; title?: string; icon: ReactNode; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), id = useId();
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("focusin", dismiss); };
  }, [open]);
  return <div ref={root} className="design-toolbar-control" onKeyDown={event => {
    if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }}>
    <Button ref={trigger} className="composition-action" aria-label={label} title={title}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(previous => !previous)} leadingIcon={icon} />
    {open && <div id={id} className="design-toolbar-menu" role="group" aria-label={label}>{children(() => {
      setOpen(false); trigger.current?.focus({ preventScroll: true });
    })}</div>}
  </div>;
}
