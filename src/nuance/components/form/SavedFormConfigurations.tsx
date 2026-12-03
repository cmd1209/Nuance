import { Pencil, Trash2 } from "lucide-react";
import { FORM_GROUPS, FORM_SETTING_LABELS, MAX_SAVED_FORM_CONFIGURATIONS, type SavedFormConfiguration } from "../../domain/form";
import { CollectionGrid } from "../CollectionGrid";
import { Button } from "../Button";
import { FormSettingIcon } from "./FormSettingIcon";

export function SavedFormConfigurations<T extends SavedFormConfiguration>({ items, onOpen, onDelete, busy = false }: {
  items: readonly T[];
  onOpen: (item: T) => void;
  onDelete?: (item: T) => void;
  busy?: boolean;
}) {
  return <div className="form-groups form-groups--saved">
    {FORM_GROUPS.map(group => <section key={group.id} className="form-group" aria-labelledby={`form-saved-${group.id}`}>
      <header className="form-group__heading"><h2 id={`form-saved-${group.id}`}>{group.title}</h2></header>
      {group.settings.filter(setting => items.some(item => item.setting === setting)).map(setting => {
        const configurations = items.filter(item => item.setting === setting);
        return <div key={setting} className="form-saved-component">
          <div className="form-saved-component__heading">
            <h3>{FORM_SETTING_LABELS[setting]}</h3>
            <span>{configurations.length}/{MAX_SAVED_FORM_CONFIGURATIONS}</span>
          </div>
          <CollectionGrid items={configurations} className="form-grid--saved" label={`Saved ${FORM_SETTING_LABELS[setting]}`}
            renderItem={item => <div className="form-study-card">
              <span className="form-setting__identity">
                <FormSettingIcon setting={setting} />
                <span className="form-setting__name">{item.name}</span>
              </span>
              <div className="form-study-card__actions">
                <Button disabled={busy} aria-label={`Edit ${item.name}`} title="Edit study"
                  onClick={() => onOpen(item)} leadingIcon={<Pencil size={16} aria-hidden="true" />} />
                {onDelete && <Button disabled={busy} aria-label={`Delete ${item.name}`} title="Delete study"
                  onClick={() => onDelete(item)} leadingIcon={<Trash2 size={16} aria-hidden="true" />} />}
              </div>
            </div>} />
        </div>;
      })}
      {!items.some(item => (group.settings as readonly string[]).includes(item.setting)) && <p className="form-group__empty">No saved components yet.</p>}
    </section>)}
  </div>;
}
