import { readDesignDensity, type DesignDensity } from "./density";
import { readDesignColorSettings, type DesignColorSettings } from "./designColors";
import { deserializeComposition } from "./serialization";
import type { Composition } from "./composition";
import { readFormStudy, formSizingIssues, type FormStudyDocument } from "./formStudies";
import { selectTypeface, typefaceById, type TypefaceSelection } from "./typefaces";

import { readDesignTypography, typographySizingIssue, type DesignTypography } from "./designTypography";

export const MAX_SAVED_DESIGNS = 4;
export type DesignTemplate = "landing" | "dashboard";
export interface DesignDocument {
  schemaVersion: 1;
  id: string;
  name: string;
  template: DesignTemplate;
  density?: DesignDensity;
  color: Composition;
  colorSettings?: DesignColorSettings;
  typeface: TypefaceSelection;
  headingTypeface?: TypefaceSelection;
  typography?: DesignTypography;
  forms: FormStudyDocument[];
}
export interface SavedDesign { document: DesignDocument; updatedAt: string }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export const validDesignName = (name: string) => name.trim().length > 0 && name.trim().length <= 80;

function readDesignTypeface(raw: unknown): TypefaceSelection {
  if (!object(raw) || typeof raw.fontId !== "string") throw new Error("This design contains unsupported typeface settings.");
  const canonical = selectTypeface(raw.fontId), font = typefaceById(canonical.fontId), selection = raw;
  if (selection.source !== canonical.source || selection.registryVersion !== canonical.registryVersion
    || selection.fontWeight !== undefined && (typeof selection.fontWeight !== "number" || !font.availableWeights.includes(selection.fontWeight))
    || selection.alphabet !== undefined && typeof selection.alphabet !== "boolean"
    || selection.custom !== undefined && typeof selection.custom !== "boolean"
    || selection.customText !== undefined && (typeof selection.customText !== "string" || selection.customText.length > 2000)) {
    throw new Error("This design contains unsupported typeface settings.");
  }
  return { ...canonical, fontWeight: selection.fontWeight as number | undefined,
    ...(selection.alphabet === undefined ? {} : { alphabet: selection.alphabet as boolean }),
    ...(selection.custom === undefined ? {} : { custom: selection.custom as boolean }),
    ...(selection.customText === undefined ? {} : { customText: selection.customText as string }) };
}

/** Snapshot validated ingredient settings; never save owner IDs or font binaries. */
export function readDesign(raw: unknown): DesignDocument {
  if (!object(raw) || raw.schemaVersion !== 1 || typeof raw.id !== "string" || !uuid.test(raw.id)
    || typeof raw.name !== "string" || !validDesignName(raw.name) || !["landing", "dashboard"].includes(String(raw.template))
    || !object(raw.typeface) || typeof raw.typeface.fontId !== "string" || !Array.isArray(raw.forms) || raw.forms.length < 1 || raw.forms.length > 20) {
    throw new Error("This saved design has an unsupported format.");
  }
  const density = readDesignDensity(raw.density);
  const color = deserializeComposition(JSON.stringify(raw.color));
  const colorSettings = readDesignColorSettings(raw.colorSettings, color);
  const typeface = readDesignTypeface(raw.typeface);
  const headingTypeface = raw.headingTypeface === undefined ? undefined : readDesignTypeface(raw.headingTypeface);
  const forms = raw.forms.map(readFormStudy);
  const effectiveDensity = forms.find(form => form.setting === "density")?.values.preset ?? density;
  const typography = readDesignTypography(raw.typography, typeface, headingTypeface);
  const typographyIssue = typographySizingIssue(typography, forms.find(form => form.setting === "sizing"));
  if (typographyIssue) throw new Error(typographyIssue);
  if (new Set(forms.map(form => form.setting)).size !== forms.length) throw new Error("Choose one configuration per Form component.");
  if (formSizingIssues(forms).length) {
    throw new Error("Choose a Size & Space system containing every token used by the selected Form schemes.");
  }
  return { schemaVersion: 1, id: raw.id, name: raw.name.trim(), template: raw.template as DesignTemplate,
    ...(effectiveDensity ? { density: effectiveDensity } : {}), color, ...(colorSettings ? { colorSettings } : {}), typeface, ...(headingTypeface ? { headingTypeface } : {}), ...(typography ? { typography } : {}), forms };
}
