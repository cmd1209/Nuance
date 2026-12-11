import { useEffect, useId, useRef, useState } from "react";
import { validDesignName, type DesignDocument } from "../domain/designs";
import { DESIGN_EXPORT_FORMATS, type DesignExportFormat } from "../export/designFormats";
import { downloadDesign } from "../export/designDownload";
import { Button } from "./Button";
import { Select } from "./Select";
import "./design-export.css";

export function DesignExportDialog({ document, onClose }: { document: DesignDocument; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId();
  const [name, setName] = useState(document.name), [format, setFormat] = useState<DesignExportFormat>("css"), [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current!, previous = window.document.activeElement as HTMLElement | null;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="account-dialog design-export-dialog" aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); onClose(); }}>
    <form onSubmit={event => {
      event.preventDefault(); if (!validDesignName(name)) return;
      try { downloadDesign({ ...document, name: name.trim() }, format); onClose(); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "Export could not be created."); }
    }}>
      <h2 id={`${id}-title`}>Export design</h2>
      <label className="design-save-field" htmlFor={`${id}-name`}>Name
        <input id={`${id}-name`} value={name} required maxLength={80} onChange={event => setName(event.target.value)} />
      </label>
      <label className="design-save-field" htmlFor={`${id}-format`}>Format
        <Select id={`${id}-format`} aria-label="Format" autoFocus value={format} onChange={event => { setFormat(event.target.value as DesignExportFormat); setError(""); }}>
          {DESIGN_EXPORT_FORMATS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </Select>
      </label>
      <p className="design-export-dialog__description">{DESIGN_EXPORT_FORMATS.find(item => item.id === format)!.description}</p>
      {error && <p role="alert">{error}</p>}
      <div className="account-dialog__actions"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!validDesignName(name)}>Download</Button></div>
    </form>
  </dialog>;
}
