import { useEffect, useRef, useState } from "react";
import { MAX_SAVED_DESIGNS, validDesignName, type DesignDocument } from "../domain/designs";
import { Button } from "./Button";

export function DesignSaveDialog({ current, count, mode, busy, error, onSave, onCancel }: {
  current?: DesignDocument; count: number; mode: "save" | "rename"; busy: boolean; error: string;
  onSave: (name: string, asNew: boolean) => void; onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(current?.name ?? "Untitled design");
  const [asNew, setAsNew] = useState(false);
  const full = (!current || asNew) && count >= MAX_SAVED_DESIGNS;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current!.showModal();
    return () => { dialog.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="account-dialog" aria-labelledby="design-save-title"
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form className="account-dialog__form" onSubmit={event => { event.preventDefault(); if (!busy && !full && validDesignName(name)) onSave(name.trim(), asNew); }}>
      <h2 id="design-save-title">{mode === "rename" ? "Rename design" : "Save design"}</h2>
      <label className="design-save-field">Name<input autoFocus required maxLength={80} value={name} disabled={busy} onChange={event => setName(event.target.value)} /></label>
      {current && mode === "save" && <label className="design-save-copy"><input type="checkbox" checked={asNew} disabled={busy || count >= MAX_SAVED_DESIGNS} onChange={event => setAsNew(event.target.checked)} />Save as a new design</label>}
      {count >= MAX_SAVED_DESIGNS && <p>All four slots are in use. You can update a saved design or delete one to make room.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="account-dialog__actions"><Button disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || full || !validDesignName(name)} aria-busy={busy}>
          {busy ? "Saving…" : mode === "rename" ? "Rename design" : current && !asNew ? "Update design" : "Save design"}
        </Button>
      </div>
    </form>
  </dialog>;
}
