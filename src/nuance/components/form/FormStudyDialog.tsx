import { Select } from "../Select";
import { useEffect, useId, useRef, useState } from "react";
import { MAX_SAVED_FORM_CONFIGURATIONS } from "../../domain/form";
import { validStudyName, type FormStudyDocument } from "../../domain/formStudies";
import { Button } from "../Button";

export function FormStudyDialog({ study, saved, busy, error, onCancel, onSave, setting = "sizing" }: {
  study?: FormStudyDocument;
  saved: readonly FormStudyDocument[];
  setting?: FormStudyDocument["setting"];
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSave: (name: string, targetId?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const prefix = useId();
  const [name, setName] = useState(study?.name ?? (setting === "alignment" ? "Alignment" : setting === "gradients" ? "Gradients" : setting === "grids" ? "Grids" : setting === "containers" ? "Containers" : setting === "density" ? "Density" : setting === "surface-treatment" ? "Surface treatment" : setting === "buttons" ? "Buttons" : setting === "interaction-states" ? "Interaction states" : setting === "borders" ? "Borders scheme" : setting === "radii" ? "Radii scheme" : setting === "spacing" ? "Spacing scheme" : "Size & Space"));
  const [asNew, setAsNew] = useState(false);
  const [replacement, setReplacement] = useState("");
  const updating = !!study && !asNew;
  const full = !updating && saved.length >= MAX_SAVED_FORM_CONFIGURATIONS;
  const target = updating ? study.id : full ? replacement : undefined;
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="account-dialog form-study-dialog" aria-labelledby={`${prefix}-title`}
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form className="account-dialog__form" onSubmit={event => { event.preventDefault(); if (!busy && validStudyName(name) && (!full || replacement)) onSave(name.trim(), target); }}>
      <h2 id={`${prefix}-title`}>Save {setting === "alignment" ? "Alignment" : setting === "gradients" ? "Gradients" : setting === "grids" ? "Grids" : setting === "containers" ? "Containers" : setting === "density" ? "Density" : setting === "surface-treatment" ? "surface treatment" : setting === "buttons" ? "buttons" : setting === "interaction-states" ? "interaction states" : setting === "borders" ? "borders scheme" : setting === "radii" ? "radii scheme" : setting === "spacing" ? "spacing scheme" : "Size & Space"}</h2>
      <label className="form-study-dialog__field">Name
        <input autoFocus type="text" value={name} maxLength={80} required disabled={busy} onChange={event => setName(event.target.value)} />
      </label>
      {study && <label className="form-study-dialog__new">
        <input type="checkbox" checked={asNew} disabled={busy} onChange={event => setAsNew(event.target.checked)} />Save as a new study
      </label>}
      {full && <label className="form-study-dialog__field">
        Both slots are in use. Choose a study to replace.
        <Select aria-label="Study to replace" required value={replacement} disabled={busy} onChange={event => setReplacement(event.target.value)}>
          <option value="">Choose a study…</option>
          {saved.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </label>}
      {error && <p role="alert">{error}</p>}
      <div className="account-dialog__actions">
        <Button disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || !validStudyName(name) || full && !replacement} aria-busy={busy}>
          {busy ? "Saving…" : full ? "Replace study" : updating ? "Update study" : "Save study"}
        </Button>
      </div>
    </form>
  </dialog>;
}
