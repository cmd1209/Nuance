import type { DesignColorSettings } from "../domain/designColors";
import type { DesignTypography } from "../domain/designTypography";
import type { FormSettingId } from "../domain/form";

/** References to saved ingredients, independent of preview layout or source documents. */
export interface DesignSelection {
  ownerId: string | null;
  colorId: string | null;
  colorSettings?: DesignColorSettings;
  typefaceId: string | null;
  pairing?: boolean;
  typography?: DesignTypography;
  headingTypefaceId?: string | null;
  formIds: Partial<Record<FormSettingId, string>>;
}
export interface DesignLibraries {
  colors: readonly { id: string }[];
  typefaces: readonly { id: string }[];
  forms: readonly { id: string; setting: FormSettingId }[];
}
export type DesignSelectionAction =
  | { type: "restore"; selection: DesignSelection }
  | { type: "reset"; ownerId: string | null }
  | { type: "sync"; ownerId: string | null; libraries: DesignLibraries }
  | { type: "color"; ownerId: string; id: string }
  | { type: "colors"; ownerId: string; id: string; settings?: DesignColorSettings }
  | { type: "typeface"; ownerId: string; id: string }
  | { type: "typography"; ownerId: string; bodyId: string; headingId: string | null; typography?: DesignTypography }
  | { type: "remove-form"; ownerId: string; setting: FormSettingId }
  | { type: "form"; ownerId: string; id: string; setting: FormSettingId };

export const createDesignSelection = (ownerId: string | null): DesignSelection => ({ ownerId, colorId: null, typefaceId: null, formIds: {} });

export function reconcileDesignSelection(state: DesignSelection, ownerId: string | null, libraries: DesignLibraries): DesignSelection {
  if (state.ownerId !== ownerId) return createDesignSelection(ownerId);
  const colorId = libraries.colors.some(item => item.id === state.colorId) ? state.colorId : null;
  const typefaceId = libraries.typefaces.some(item => item.id === state.typefaceId) ? state.typefaceId : null;
  const headingTypefaceId = state.pairing ? libraries.typefaces.some(item => item.id === state.headingTypefaceId) ? state.headingTypefaceId : null : undefined;
  const formIds = Object.fromEntries(Object.entries(state.formIds).filter(([setting, id]) =>
    libraries.forms.some(item => item.id === id && item.setting === setting))) as DesignSelection["formIds"];
  if (colorId === state.colorId && typefaceId === state.typefaceId && headingTypefaceId === state.headingTypefaceId && Object.keys(formIds).length === Object.keys(state.formIds).length) return state;
  return { ...state, colorId, typefaceId, ...(state.pairing ? { headingTypefaceId } : {}), formIds };
}

export function designSelectionReducer(state: DesignSelection, action: DesignSelectionAction): DesignSelection {
  if (action.type === "restore") return { ...action.selection, formIds: { ...action.selection.formIds } };
  if (action.type === "reset") return createDesignSelection(action.ownerId);
  if (action.type === "sync") return reconcileDesignSelection(state, action.ownerId, action.libraries);
  const current = state.ownerId === action.ownerId ? state : createDesignSelection(action.ownerId);
  if (action.type === "remove-form") {
    const formIds = { ...current.formIds };
    delete formIds[action.setting];
    return { ...current, formIds };
  }
  if (action.type === "typography") {
    const { pairing: _pairing, headingTypefaceId: _heading, typography: _typography, ...base } = current;
    return { ...base, typefaceId: action.bodyId, ...(action.typography ? { typography: action.typography } : {}), ...(action.headingId ? { pairing: true, headingTypefaceId: action.headingId } : {}) };
  }
  if (action.type === "colors" || action.type === "color") {
    if (action.type === "color" && current.colorId === action.id) return current;
    const { colorSettings: _settings, ...base } = current;
    return { ...base, colorId: action.id, ...(action.type === "colors" && action.settings ? { colorSettings: action.settings } : {}) };
  }
  if (action.type === "typeface") return current.typefaceId === action.id ? current : { ...current, typefaceId: action.id };
  if (action.setting === "sizing") {
    const { spacing: _legacySpacing, ...formIds } = current.formIds;
    return { ...current, formIds: { ...formIds, sizing: action.id } };
  }
  return current.formIds[action.setting] === action.id ? current : { ...current, formIds: { ...current.formIds, [action.setting]: action.id } };
}
