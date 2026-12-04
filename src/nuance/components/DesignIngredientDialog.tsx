import { useEffect, useId, useRef, type ReactNode } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "./Button";

export interface DesignIngredient {
  id: string; title: string; label: string; icon: ReactNode; value: string | null;
  options: readonly { value: string; label: string; content: ReactNode }[];
  onSelect: (id: string) => void; onEdit: () => void; editLabel: string; empty: string;
  loading?: boolean; error?: string; onRetry?: () => void;
}

export function DesignIngredientDialog({ ingredient, onClose }: { ingredient: DesignIngredient; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    const selected = element.querySelector<HTMLElement>('[aria-pressed="true"]');
    (selected ?? element.querySelector<HTMLElement>('[data-ingredient-option]'))?.focus();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="account-dialog design-ingredient-dialog" aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <header className="account-dialog__heading">
      <h2 id={`${id}-title`}>Choose {ingredient.title}</h2>
      <Button aria-label="Close chooser" title="Close chooser" onClick={onClose} leadingIcon={<X size={20} aria-hidden="true" />} />
    </header>
    <p className="designs-ingredient__count">{ingredient.options.length} saved</p>
    {ingredient.loading && <p role="status">Loading saved {ingredient.title.toLowerCase()}…</p>}
    {ingredient.error && <div><p role="alert">{ingredient.error}</p>{ingredient.onRetry && <Button onClick={ingredient.onRetry}>Try again</Button>}</div>}
    {!ingredient.loading && !ingredient.error && !ingredient.options.length && <p>{ingredient.empty}</p>}
    <div className="design-ingredient-options" role="group" aria-label={`${ingredient.title} choices`}>
      {ingredient.options.map(option => <button key={option.value} type="button" className="design-ingredient-option" data-ingredient-option=""
        aria-label={option.label} aria-pressed={ingredient.value === option.value} onClick={() => { ingredient.onSelect(option.value); onClose(); }}>
        <span className="design-ingredient-option__content">{option.content}</span>
        {ingredient.value === option.value && <Check size={16} aria-hidden="true" />}
      </button>)}
    </div>
    <footer className="account-dialog__actions">
      <Button aria-label={ingredient.editLabel} onClick={() => { onClose(); ingredient.onEdit(); }} leadingIcon={<Pencil size={16} aria-hidden="true" />}>{ingredient.editLabel}</Button>
    </footer>
  </dialog>;
}
