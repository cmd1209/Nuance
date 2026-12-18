import type { ReactNode } from "react";
import { EditorHeader } from "../EditorHeader";
import { Plus, Trash2 } from "lucide-react";
import { MAX_SAVED_FORM_CONFIGURATIONS, FORM_SETTING_LABELS, type FormSettingId } from "../../domain/form";
import type { FormStudyDocument } from "../../domain/formStudies";
import { Button } from "../Button";
import "./form-study-switcher.css";

/** Saved schemes live beside their component's controls. */
export function FormStudySwitcher({ setting, items, currentId, busy, actions, onOpen, onNew, onDelete }: {
  setting: FormSettingId; items: readonly FormStudyDocument[]; currentId?: string; busy: boolean;
  actions?: ReactNode;
  onOpen: (item: FormStudyDocument) => void; onNew: () => void; onDelete: (item: FormStudyDocument) => void;
}) {
  const schemes = items.filter(item => item.setting === setting).sort((a, b) => a.name.localeCompare(b.name));
  const current = schemes.find(item => item.id === currentId);
  return <EditorHeader className="form-study-switcher editor-header--reading" label={`${FORM_SETTING_LABELS[setting]}${setting === "radii" || setting === "borders" ? " scheme" : ""} actions`}
    actionsClassName="form-study-switcher__actions" name={<div className="form-study-switcher__names" role="group" aria-label={`Saved ${FORM_SETTING_LABELS[setting]}`}>
      {schemes.map(item => <Button key={item.id} className="form-study-switcher__name" disabled={busy}
        aria-label={`Edit ${item.name}`} title={item.name} aria-pressed={item.id === currentId} data-form-study-id={item.id}
        onClick={() => onOpen(item)}>{item.name}</Button>)}
      <Button id="form-study-new" className="form-study-switcher__name" disabled={busy} aria-label={`New ${FORM_SETTING_LABELS[setting]}`}
        title={`New ${FORM_SETTING_LABELS[setting]}`} aria-pressed={!current} onClick={onNew} leadingIcon={<Plus size={16} aria-hidden="true" />}>New</Button>
    </div>} actions={<>
      {actions}
      {schemes.length > 0 && <>
        <span className="form-study-switcher__count" aria-label={`${schemes.length} saved of ${MAX_SAVED_FORM_CONFIGURATIONS} slots`}>{schemes.length}/{MAX_SAVED_FORM_CONFIGURATIONS}</span>
        {current && <Button className="composition-action" disabled={busy} aria-label={`Delete ${current.name}`} title={`Delete ${current.name}`}
          onClick={() => onDelete(current)} leadingIcon={<Trash2 size={18} aria-hidden="true" />} />}
      </>}
    </>} />;
}
