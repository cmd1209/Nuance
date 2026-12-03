import type { ReactNode } from "react";

/** Compact identity shared by saved Form studies and the Design ingredient lists. */
export function IngredientCard({ icon, name, children, className = "" }: {
  icon: ReactNode; name: ReactNode; children?: ReactNode; className?: string;
}) {
  return <div className={`ingredient-card ${className}`.trim()}>
    <span className="ingredient-card__identity">
      {icon}
      <span className="ingredient-card__name">{name}</span>
    </span>
    {children}
  </div>;
}
