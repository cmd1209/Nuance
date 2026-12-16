import { useEffect, useId, useRef, type ReactNode } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "./Button";

export interface DesignIngredient {
  id: string; title: string; label: string; icon: ReactNode; value: string | null;
  options: readonly { value: string; label: string; description?: string; content: ReactNode; onEdit?: () => void }[];
  onSelect: (id: string) => void; onEdit: () => void; editLabel: string; empty: string;
  savedCount?: number; loading?: boolean; error?: string; onRetry?: () => void;
}

export function DesignIngredientDialog({ ingredient, onClose, beforeChoices, afterChoices, footerActions, choices, onEscape, showCount = true, closeOnSelect = true, className = "" }: {
  ingredient: DesignIngredient; onClose: () => void; beforeChoices?: ReactNode; afterChoices?: ReactNode; footerActions?: ReactNode;
  showCount?: boolean; onEscape?: () => boolean; choices?: ReactNode; closeOnSelect?: boolean; className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    const selected = element.querySelector<HTMLElement>('[data-ingredient-option][aria-pressed="true"]');
    (selected ?? element.querySelector<HTMLElement>('[data-ingredient-option], [data-ingredient-field]'))?.focus();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  const editable = ingredient.options.filter(option => option.onEdit);
  const directEdit = ingredient.options.find(option => option.value === ingredient.value && option.onEdit) ?? (editable.length === 1 ? editable[0] : undefined);
  return <dialog ref={dialog} className={`account-dialog design-ingredient-dialog ${className}`.trim()} aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); if (!onEscape?.()) onClose(); }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <header className="account-dialog__heading">
      <h2 id={`${id}-title`}>{editable.length > 1 ? "Choose or edit" : "Choose"} {ingredient.title}</h2>
      <Button aria-label="Close chooser" title="Close chooser" onClick={onClose} leadingIcon={<X size={20} aria-hidden="true" />} />
    </header>
    {showCount && (ingredient.savedCount ?? ingredient.options.length) > 0 && <p className="designs-ingredient__count">{ingredient.savedCount ?? ingredient.options.length} saved</p>}
    {ingredient.loading && <p role="status">Loading saved {ingredient.title.toLowerCase()}…</p>}
    {ingredient.error && <div><p role="alert">{ingredient.error}</p>{ingredient.onRetry && <Button onClick={ingredient.onRetry}>Try again</Button>}</div>}
    {!ingredient.loading && !ingredient.error && !ingredient.options.length && <p>{ingredient.empty}</p>}
    {beforeChoices}
    {choices ?? <div className="design-ingredient-options" role="group" aria-label={`${ingredient.title} choices`}>
      {ingredient.options.map(option => <div key={option.value} className="design-ingredient-option-row"><button type="button" className="design-ingredient-option" data-ingredient-option=""
        aria-label={option.label} aria-description={option.description} aria-pressed={ingredient.value === option.value} onClick={() => { ingredient.onSelect(option.value); if (closeOnSelect) onClose(); }}>
        <span className="design-ingredient-option__content">{option.content}</span>
        {ingredient.value === option.value && <Check size={16} aria-hidden="true" />}
      </button>
        {option.onEdit && editable.length > 1 && <Button className="composition-action design-ingredient-option-edit" aria-label={`Edit ${option.label}`} title={`Edit ${option.label}`}
          onClick={() => { onClose(); option.onEdit?.(); }} leadingIcon={<Pencil size={16} aria-hidden="true" />} />}
      </div>)}
    </div>}
    {afterChoices}
    {(editable.length <= 1 || !!choices || footerActions) && <footer className="account-dialog__actions">
      {(editable.length <= 1 || !!choices) && <Button aria-label={directEdit ? `Edit ${directEdit.label}` : ingredient.editLabel} title={directEdit ? `Edit ${directEdit.label}` : ingredient.editLabel} onClick={() => { onClose(); if (directEdit?.onEdit) directEdit.onEdit(); else ingredient.onEdit(); }} leadingIcon={<Pencil size={16} aria-hidden="true" />} />}
      {footerActions}
    </footer>}
  </dialog>;
}
