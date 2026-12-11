import type { SavedTypeface } from "../../account/typefaceRepository";
import { typefaceFamily } from "../../domain/typefaces";
import { IngredientCard } from "../IngredientCard";
import { Icon } from "../Icon";
import { useSpecimenFont } from "./useSpecimenFont";

export function DesignTypefaceCard({ item, active, assignment }: { item: SavedTypeface; active: boolean; assignment?: string }) {
  const font = item.typeface;
  const weight = item.selection.fontWeight ?? font.loading.specimenWeight;
  const { element, status } = useSpecimenFont(font, active, weight);
  return <div ref={element} data-font-id={font.id} data-font-status={status}>
    <IngredientCard icon={<Icon name="type" size={20} />} name={
      <><span style={{ fontFamily: typefaceFamily(font), fontWeight: weight, fontSynthesis: "none" }}>{font.family}</span>
      {assignment && <span className="design-type-assignment">{assignment}</span>}</>
    } />
  </div>;
}
