import { useEffect, useRef } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { SavedDesign } from "../domain/designs";
import { paletteAttribution } from "../domain/composition";
import { typefaceById } from "../domain/typefaces";
import { FORM_GROUPS, FORM_SETTING_LABELS } from "../domain/form";
import { DesignPreviewSurface } from "./DesignPreview";
import { FormSettingIcon } from "./form/FormSettingIcon";
import { Icon } from "./Icon";
import { Button } from "./Button";

const THUMBNAIL_WIDTH = 960;

export function SavedDesignCard({ item, active, busy, onOpen, onDelete }: {
  item: SavedDesign; active: boolean; busy: boolean; onOpen: () => void; onDelete: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = frame.current;
    if (!active || !element) return;
    const measure = () => element.style.setProperty("--design-thumbnail-scale", String(element.clientWidth / THUMBNAIL_WIDTH));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active]);
  const design = item.document, font = typefaceById(design.typeface.fontId);
  const typeface = { id: font.id, typeface: font, selection: design.typeface, updatedAt: item.updatedAt };
  const savedForms = FORM_GROUPS.flatMap(group => group.settings).flatMap(setting => design.forms.filter(form => form.setting === setting));
  const heading = design.headingTypeface ? { id: design.headingTypeface.fontId, typeface: typefaceById(design.headingTypeface.fontId), selection: design.headingTypeface, updatedAt: item.updatedAt } : undefined;
  const ingredients = [
    { id: "color", label: `Color: ${paletteAttribution(design.color)} · ${design.color.colors.map(color => color.hex).join(", ")}`, icon: <Icon name="color" size={20} /> },
    { id: "type", label: heading ? `Type: Body & UI: ${font.family} · ${design.typography?.body?.weight ?? design.typeface.fontWeight ?? font.loading.specimenWeight}; Headings: ${heading.typeface.family} · ${design.typography?.headings?.weight ?? heading.selection.fontWeight ?? heading.typeface.loading.specimenWeight}` : `Type: ${font.family} · ${design.typography?.body?.weight ?? design.typeface.fontWeight ?? font.loading.specimenWeight}`, icon: <Icon name="type" size={20} /> },
    ...savedForms.map(form => ({ id: form.setting, label: `${FORM_SETTING_LABELS[form.setting]}: ${form.name}`, icon: <FormSettingIcon setting={form.setting} /> })),
  ];
  return <div className="saved-design-card" data-design-id={design.id}>
    <div className="saved-design-card__thumbnail" ref={frame}>
      <div className="saved-design-card__canvas" aria-hidden="true" style={{ width: THUMBNAIL_WIDTH }}>
        <DesignPreviewSurface alignment={design.forms.find(form => form.setting === "alignment")} gradients={design.forms.find(form => form.setting === "gradients")} grids={design.forms.find(form => form.setting === "grids")} containers={design.forms.find(form => form.setting === "containers")} density={design.forms.find(form => form.setting === "density")?.values.preset ?? design.density} surfaces={design.forms.find(form => form.setting === "surface-treatment")} buttons={design.forms.find(form => form.setting === "buttons")} interactions={design.forms.find(form => form.setting === "interaction-states")} colorSettings={design.colorSettings} typography={design.typography} composition={design.color} typeface={typeface} headingTypeface={heading} template={design.template} active={active}
          sizing={design.forms.find(form => form.setting === "sizing")} spacing={design.forms.find(form => form.setting === "spacing")} radii={design.forms.find(form => form.setting === "radii")} borders={design.forms.find(form => form.setting === "borders")} />
      </div>
      <Button className="saved-design-card__open" disabled={busy} aria-label={`Open design ${design.name}`} title={`Open ${design.name}`} onClick={onOpen} />
    </div>
    <div className="saved-design-card__identity">
      <h3>{design.name}</h3>
      <p>{design.template === "dashboard" ? "Dashboard" : "Landing page"}</p>
    </div>
    <div className="saved-design-card__footer">
      <ul className="saved-design-card__ingredients" aria-label={`Ingredients in ${design.name}`}>
        {ingredients.map(ingredient => <li key={ingredient.id}>
          <span role="img" aria-label={ingredient.label} title={ingredient.label}>{ingredient.icon}</span>
        </li>)}
      </ul>
      <div className="design-saved-actions">
        <Button disabled={busy} aria-label={`Edit ${design.name}`} title="Edit design" onClick={onOpen} leadingIcon={<Pencil size={16} aria-hidden="true" />} />
        <Button disabled={busy} aria-label={`Delete ${design.name}`} title="Delete design" onClick={onDelete} leadingIcon={<Trash2 size={16} aria-hidden="true" />} />
      </div>
    </div>
  </div>;
}
