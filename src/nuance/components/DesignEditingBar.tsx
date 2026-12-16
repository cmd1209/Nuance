import { forwardRef, useId, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "./Button";
import type { DesignIngredient } from "./DesignIngredientDialog";

const SHORT_LABELS: Record<string, string> = { color: "Color", type: "Type", sizing: "Size", "surface-treatment": "Surfaces" };

interface IngredientControlsProps {
  items: { ingredient: DesignIngredient; summary: string; selected: boolean; pairing?: boolean; headingValue?: string }[];
  busy: boolean; onChoose: (id: string) => void;
}

export function DesignIngredientControls({ items, busy, onChoose, compact = false }: IngredientControlsProps & { compact?: boolean }) {
  const prefix = useId();
  return <div className={compact ? "design-ingredient-bar" : "design-ingredient-grid"} role="group" aria-label="Design ingredients">
      {items.map(({ ingredient, summary, selected, pairing, headingValue }) => {
        const directEdit = !ingredient.loading && !ingredient.error && ingredient.options.length === 1 && !!ingredient.options[0].onEdit;
        return <div key={ingredient.id} className="design-ingredient-control">
        <Button className="design-ingredient-tile" disabled={busy} aria-label={ingredient.label} aria-describedby={`${prefix}-${ingredient.id}`}
          aria-haspopup={directEdit ? undefined : "dialog"} title={directEdit ? `Edit ${ingredient.options[0].label}` : `${ingredient.title} · ${summary}`} data-value={ingredient.value ?? ""} data-selected={selected}
          data-pairing={pairing} data-heading-value={headingValue} onClick={() => onChoose(ingredient.id)} leadingIcon={ingredient.icon}>
          {compact ? SHORT_LABELS[ingredient.id] ?? ingredient.title : ingredient.title}
        </Button>
        {selected && <Check className="design-ingredient-tile__check" size={compact ? 10 : 14} aria-hidden="true" />}
        <span className="design-ingredient-value" id={`${prefix}-${ingredient.id}`}>{summary}</span>
      </div>; })}
  </div>;
}

/** Mobile editing controls stay independent of the template switch and its placement. */
export const DesignEditingBar = forwardRef<HTMLDivElement, IngredientControlsProps & { children: ReactNode }>(function DesignEditingBar({ children, ...props }, ref) {
  return <div ref={ref} className="design-editing-bar" role="region" aria-label="Design editing tools">
    {children}
    <DesignIngredientControls {...props} compact />
  </div>;
});
