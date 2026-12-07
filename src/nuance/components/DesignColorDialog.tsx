import { Select } from "./Select";
import type { InteractionStudy } from "../domain/formStudies";
import { RotateCcw } from "lucide-react";
import { DesignColorRolePicker } from "./DesignColorRolePicker";
import { useId, useState } from "react";
import { paletteAttribution, type Composition } from "../domain/composition";
import { COLOR_SPECTRUM_VERSION, colorSpectrum } from "../domain/colorSpectrum";
import { DESIGN_BASE_COLOR_ROLES, DESIGN_INTERACTION_COLOR_ROLES, readDesignColorSettings, type DesignColorReference, type DesignColorRole, type DesignColorSettings } from "../domain/designColors";
import { previewColors, previewContrast, previewInteractions } from "../domain/designPreview";
import { DesignIngredientDialog, type DesignIngredient } from "./DesignIngredientDialog";
import { Button } from "./Button";
import "./design-colors.css";

/** Palette and role choices stay local until the user applies them together. */
export function DesignColorDialog({ ingredient, palettes, selected, settings, interactions, buttons = false, onApply, onClose }: {
  buttons?: boolean; interactions?: InteractionStudy; ingredient: DesignIngredient; palettes: readonly Composition[]; selected?: Composition; settings?: DesignColorSettings;
  onApply: (paletteId: string, settings?: DesignColorSettings) => void; onClose: () => void;
}) {
  const [paletteId, setPaletteId] = useState(selected?.id ?? "");
  const [draft, setDraft] = useState<DesignColorSettings>(settings ?? { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} });
  const id = useId();
  const [showStates, setShowStates] = useState(false);
  const [openRole, setOpenRole] = useState<DesignColorRole | null>(null);
  const [familyId, setFamilyId] = useState("");
  const palette = palettes.find(item => item.id === paletteId);
  let validated: DesignColorSettings | undefined, issue = "";
  try { if (palette) validated = readDesignColorSettings(draft, palette); }
  catch { issue = "Some mappings are unavailable. Choose available shades or reset the mappings."; }
  const colors = previewColors(palette, draft);
  const stateColors = previewInteractions(palette, draft, interactions?.values);
  const hasStates = buttons || !!interactions || DESIGN_INTERACTION_COLOR_ROLES.some(role => !!draft.roles[role.id]);
  const roleHex = { hover: stateColors.hover, active: stateColors.active, focus: stateColors.focus, background: colors.background, surface: colors.surface, text: colors.ink, muted: colors.muted, border: colors.border, accent: colors.accent, onAccent: colors.accentInk };
  const families = palette?.colors.map((color, index) => ({ id: color.id, name: color.origin === "generated" || !color.name ? `Color ${index + 1}` : color.name, spectrum: colorSpectrum(color.hex) })) ?? [];
  const contrastPairs: [string, string, string, number][] = [
    ["Text / Background", colors.ink, colors.background, 4.5], ["Text / Surface", colors.ink, colors.surface, 4.5],
    ["Muted text / Background", colors.muted, colors.background, 4.5], ["Muted text / Surface", colors.muted, colors.surface, 4.5],
    ["Text on accent / Accent", colors.accentInk, colors.accent, 4.5],
  ];
  if (hasStates) contrastPairs.push(["Hover", colors.accentInk, stateColors.hover, 4.5], ["Pressed", colors.accentInk, stateColors.active, 4.5],
    ["Focus / Background", stateColors.focus, colors.background, 3], ["Focus / Surface", stateColors.focus, colors.surface, 3]);
  const lowContrast = palette ? contrastPairs.flatMap(([label, foreground, background, minimum]) => {
    const ratio = previewContrast(foreground, background);
    return ratio < minimum ? [`${label}: ${ratio.toFixed(2)}:1`] : [];
  }) : [];
  function mapRole(role: DesignColorRole, value?: DesignColorReference) {
    const roles = { ...draft.roles };
    if (value) roles[role] = value; else delete roles[role];
    setDraft({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles });
  }
  function rolePicker(role: { id: DesignColorRole; label: string }) {
    return <DesignColorRolePicker key={role.id} triggerId={`${id}-${role.id}-trigger`} label={role.label} hex={roleHex[role.id]} reference={draft.roles[role.id]}
            families={families} open={openRole === role.id} familyId={familyId} onFamilyChange={setFamilyId}
            onToggle={() => {
              const reference = draft.roles[role.id];
              if (reference && "colorId" in reference) setFamilyId(reference.colorId);
              setOpenRole(previous => previous === role.id ? null : role.id);
            }} onChange={value => mapRole(role.id, value)} onDismiss={() => setOpenRole(null)} />;
  }
  return <DesignIngredientDialog ingredient={ingredient} onClose={onClose} closeOnSelect={false} showCount={false} className="design-color-dialog"
    onEscape={() => {
      if (!openRole) return false;
      document.getElementById(`${id}-${openRole}-trigger`)?.focus({ preventScroll: true });
      setOpenRole(null); return true;
    }}
    choices={<div className="design-color-controls">
      <label className="design-color-field" htmlFor={`${id}-palette`}><span>Palette</span>
        <Select id={`${id}-palette`} aria-label="Palette" data-ingredient-field value={paletteId} disabled={ingredient.loading || !palettes.length} onChange={event => {
          setOpenRole(null); setFamilyId(""); setPaletteId(event.target.value); setDraft({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} });
        }}>
          <option value="" disabled>Choose a palette</option>
          {palettes.map(item => <option key={item.id} value={item.id}>{paletteAttribution(item)}</option>)}
        </Select>
      </label>
      {palette && <>
        <div className="design-color-strip" aria-label="Selected palette">
          {palette.colors.map(color => <span key={color.id} style={{ backgroundColor: color.hex }} role="img" aria-label={color.hex} title={color.hex} />)}
        </div>
        <div className="design-color-roles" role="group" aria-label="Semantic color roles">
          {DESIGN_BASE_COLOR_ROLES.map(rolePicker)}
        </div>
        {hasStates && <Button aria-expanded={showStates} onClick={() => { setOpenRole(null); setShowStates(previous => !previous); }}>Interaction colors</Button>}
        {hasStates && showStates && <div role="group" aria-label="Interaction color roles">{DESIGN_INTERACTION_COLOR_ROLES.map(rolePicker)}</div>}
        {lowContrast.length > 0 && <p className="design-color-contrast" role="status">{hasStates ? "Low contrast" : "Low text contrast"} · {lowContrast.join(" · ")}</p>}
      </>}
      {issue && <p role="alert">{issue}</p>}
    </div>}
    footerActions={<>
      {palette && <Button aria-label="Reset mappings" title="Reset mappings" leadingIcon={<RotateCcw size={16} aria-hidden="true" />}
        onClick={() => { setOpenRole(null); setDraft({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} }); }} />}
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!palette || !!issue} onClick={() => { if (palette) { onApply(palette.id, validated); onClose(); } }}>Apply</Button>
    </>} />;
}
