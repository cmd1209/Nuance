import { BUTTONS_GENERATOR_VERSION, readButtonsConfiguration, resolveButtons, type ButtonsConfiguration } from "./buttons";
import { INTERACTIONS_GENERATOR_VERSION, readInteractionConfiguration, type InteractionConfiguration } from "./interactions";
import { FORM_SETTING_LABELS, type FormSettingId } from "./form";
import { MIN_POINT_DISTANCE, SIZING_GENERATOR_VERSION, sizingConstraint, sizingTokens, type SizingConfiguration } from "./sizing";

import { readSpacingConfiguration, resolveSpacing, SPACING_GENERATOR_VERSION, type SpacingConfiguration } from "./spacing";

import { readRadiiConfiguration, resolveRadii, RADII_GENERATOR_VERSION, type RadiiConfiguration } from "./radii";

import { readBordersConfiguration, resolveBorders, BORDERS_GENERATOR_VERSION, type BordersConfiguration } from "./borders";

export const FORM_STUDY_SCHEMA_VERSION = 1;
export interface FormStudy<T = unknown> {
  schemaVersion: 1;
  id: string;
  setting: FormSettingId;
  name: string;
  generatorVersion: string;
  values: T;
  resolvedTokens: { name: string; value: number }[];
}
export type SizingStudy = FormStudy<SizingConfiguration> & { setting: "sizing" };
export type SpacingStudy = FormStudy<SpacingConfiguration> & { setting: "spacing" };
export type RadiiStudy = FormStudy<RadiiConfiguration> & { setting: "radii" };
export type BordersStudy = FormStudy<BordersConfiguration> & { setting: "borders" };
export type InteractionStudy = FormStudy<InteractionConfiguration> & { setting: "interaction-states" };
export type ButtonsStudy = FormStudy<ButtonsConfiguration> & { setting: "buttons" };
export type FormStudyDocument = ButtonsStudy | SizingStudy | SpacingStudy | RadiiStudy | BordersStudy | InteractionStudy;
export interface SavedFormStudy { document: FormStudyDocument; updatedAt: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validStudyName(name: string): boolean {
  return name.trim().length > 0 && name.trim().length <= 80;
}

export function createSizingStudy(id: string, name: string, values: SizingConfiguration): SizingStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "sizing", name: name.trim(),
    generatorVersion: SIZING_GENERATOR_VERSION, values, resolvedTokens: sizingTokens(values) }) as SizingStudy;
}

export function createSpacingStudy(id: string, name: string, values: SpacingConfiguration): SpacingStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "spacing", name: name.trim(),
    generatorVersion: SPACING_GENERATOR_VERSION, values, resolvedTokens: [] }) as SpacingStudy;
}

export function createRadiiStudy(id: string, name: string, values: RadiiConfiguration): RadiiStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "radii", name: name.trim(),
    generatorVersion: RADII_GENERATOR_VERSION, values, resolvedTokens: [] }) as RadiiStudy;
}

export function createBordersStudy(id: string, name: string, values: BordersConfiguration): BordersStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "borders", name: name.trim(),
    generatorVersion: BORDERS_GENERATOR_VERSION, values, resolvedTokens: [] }) as BordersStudy;
}

export function createInteractionStudy(id: string, name: string, values: InteractionConfiguration): InteractionStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "interaction-states", name: name.trim(),
    generatorVersion: INTERACTIONS_GENERATOR_VERSION, values, resolvedTokens: [] }) as InteractionStudy;
}

export function createButtonsStudy(id: string, name: string, values: ButtonsConfiguration): ButtonsStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "buttons", name: name.trim(),
    generatorVersion: BUTTONS_GENERATOR_VERSION, values, resolvedTokens: [] }) as ButtonsStudy;
}

/** A design uses one sizing scale for every selected alias scheme. */
export function formSizingIssues(forms: readonly FormStudyDocument[]) {
  const sizing = forms.find(form => form.setting === "sizing");
  return forms.flatMap<{ setting: FormSettingId; message: string }>(form => {
    if (form.setting === "sizing" || form.setting === "interaction-states") return [];
    if (form.setting === "buttons") {
      const missing = resolveButtons(form.values, sizing?.resolvedTokens ?? [], forms.find(item => item.setting === "spacing")?.values).missing;
      return missing.length ? [{ setting: form.setting, message: `Choose spacing and sizing studies containing ${missing.join(", ")} required by Buttons, or override spacing in the button editor.` }] : [];
    }
    if (form.setting === "borders") {
      const missing = resolveBorders(form.values, sizing?.resolvedTokens ?? []).missing;
      if (!missing.length) return [];
      return [{ setting: form.setting, message: !sizing ? "Choose a sizing study to apply the sizing tokens in this borders scheme."
        : `This sizing study has no ${missing.join(", ")} required by Borders. Choose another scale or edit the borders scheme.` }];
    }
    if (!sizing) return [{ setting: form.setting, message: `Choose a sizing study to apply this ${form.setting} scheme.` }];
    const missing = form.setting === "spacing" ? resolveSpacing(form.values, sizing.resolvedTokens).missing : resolveRadii(form.values, sizing.resolvedTokens).missing;
    return missing.length ? [{ setting: form.setting, message: `This sizing study has no ${missing.join(", ")} required by ${FORM_SETTING_LABELS[form.setting]}. Choose another scale or edit the ${form.setting} scheme.` }] : [];
  });
}

/** The shared envelope is versioned independently of each tool's generator. */
export function readFormStudy(raw: unknown): FormStudyDocument {
  if (!raw || typeof raw !== "object") throw new Error("This Form study could not be read.");
  const data = raw as Record<string, unknown>;
  if (data.schemaVersion !== FORM_STUDY_SCHEMA_VERSION || typeof data.id !== "string" || !UUID.test(data.id)
    || typeof data.name !== "string" || !validStudyName(data.name)
    || typeof data.setting !== "string" || !(data.setting in FORM_SETTING_LABELS)) {
    throw new Error("This Form study has an unsupported format.");
  }
  if (data.setting === "buttons" && data.generatorVersion === BUTTONS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Buttons store size references, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "buttons", generatorVersion: BUTTONS_GENERATOR_VERSION,
      values: readButtonsConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "interaction-states" && data.generatorVersion === INTERACTIONS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Interaction states store behavior settings, not sizing tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "interaction-states", generatorVersion: INTERACTIONS_GENERATOR_VERSION,
      values: readInteractionConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "spacing" && data.generatorVersion === SPACING_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Spacing stores token references, not copied pixel values.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "spacing", generatorVersion: SPACING_GENERATOR_VERSION,
      values: readSpacingConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "radii" && data.generatorVersion === RADII_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Radii stores token references, not copied pixel values.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "radii", generatorVersion: RADII_GENERATOR_VERSION,
      values: readRadiiConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "borders" && data.generatorVersion === BORDERS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Borders stores settings and token references, not copied pixel values.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "borders", generatorVersion: BORDERS_GENERATOR_VERSION,
      values: readBordersConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting !== "sizing" || data.generatorVersion !== SIZING_GENERATOR_VERSION) {
    throw new Error("This Form study requires a newer version of Nuance.");
  }
  const values = data.values as SizingConfiguration | undefined;
  if (!values || sizingConstraint(values.maxSize, values.precision, values.steps)
    || !Array.isArray(values.points) || values.points.length !== 3
    || !Array.isArray(values.positions) || values.positions.length !== 3) {
    throw new Error("This Form study contains invalid sizing settings.");
  }
  let previousY = 0, previousX = 0;
  for (let index = 0; index < 3; index++) {
    const y = values.points[index], x = values.positions[index];
    if (!Number.isFinite(y) || y < previousY || y > 1 || !Number.isFinite(x)
      || x - previousX < MIN_POINT_DISTANCE - 1e-10 || x > 1 - MIN_POINT_DISTANCE + 1e-10) {
      throw new Error("This Form study contains an invalid curve.");
    }
    previousY = y; previousX = x;
  }
  const resolvedTokens = sizingTokens(values);
  if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length !== resolvedTokens.length
    || resolvedTokens.some((token, index) => {
      const stored = (data.resolvedTokens as Record<string, unknown>[])[index];
      return !stored || token.name !== stored.name || token.value !== stored.value;
    })) throw new Error("This Form study's token values do not match its curve.");
  return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "sizing", generatorVersion: SIZING_GENERATOR_VERSION,
    values: { maxSize: values.maxSize, precision: values.precision, steps: values.steps,
      points: [...values.points], positions: [...values.positions] }, resolvedTokens };
}

export function serializeFormStudy(study: FormStudyDocument): string { return JSON.stringify(readFormStudy(study)); }
export function deserializeFormStudy(text: string): FormStudyDocument { return readFormStudy(JSON.parse(text)); }
