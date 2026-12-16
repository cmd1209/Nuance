import { ALIGNMENT_GENERATOR_VERSION, readAlignmentConfiguration, type AlignmentConfiguration } from "./alignment";
import { GRADIENTS_GENERATOR_VERSION, readGradientsConfiguration, type GradientsConfiguration } from "./gradients";
import { GRIDS_GENERATOR_VERSION, CONTAINERS_GENERATOR_VERSION, readGridsConfiguration, readContainersConfiguration, missingLayoutTokens, type GridsConfiguration, type ContainersConfiguration } from "./layoutSchemes";
import { DENSITY_GENERATOR_VERSION, readDensityConfiguration, type DensityConfiguration } from "./density";
import { BUTTONS_GENERATOR_VERSION, readButtonsConfiguration, resolveButtons, type ButtonsConfiguration } from "./buttons";
import { SURFACES_GENERATOR_VERSION, readSurfacesConfiguration, type SurfacesConfiguration } from "./surfaces";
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
export const SIZE_SPACE_GENERATOR_VERSION = "size-space-v1";
export type SizingStudy = FormStudy<SizingConfiguration & { spacing?: SpacingConfiguration }> & { setting: "sizing" };
export type SpacingStudy = FormStudy<SpacingConfiguration> & { setting: "spacing" };
export type RadiiStudy = FormStudy<RadiiConfiguration> & { setting: "radii" };
export type BordersStudy = FormStudy<BordersConfiguration> & { setting: "borders" };
export type InteractionStudy = FormStudy<InteractionConfiguration> & { setting: "interaction-states" };
export type ButtonsStudy = FormStudy<ButtonsConfiguration> & { setting: "buttons" };
export type SurfacesStudy = FormStudy<SurfacesConfiguration> & { setting: "surface-treatment" };
export type DensityStudy = FormStudy<DensityConfiguration> & { setting: "density" };
export type GridsStudy = FormStudy<GridsConfiguration> & { setting: "grids" };
export type ContainersStudy = FormStudy<ContainersConfiguration> & { setting: "containers" };
export type GradientsStudy = FormStudy<GradientsConfiguration> & { setting: "gradients" };
export type AlignmentStudy = FormStudy<AlignmentConfiguration> & { setting: "alignment" };
export type FormStudyDocument = AlignmentStudy | GradientsStudy | GridsStudy | ContainersStudy | DensityStudy | SurfacesStudy | ButtonsStudy | SizingStudy | SpacingStudy | RadiiStudy | BordersStudy | InteractionStudy;
export interface SavedFormStudy { document: FormStudyDocument; updatedAt: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validStudyName(name: string): boolean {
  return name.trim().length > 0 && name.trim().length <= 80;
}

export function createSizingStudy(id: string, name: string, values: SizingConfiguration): SizingStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "sizing", name: name.trim(),
    generatorVersion: SIZING_GENERATOR_VERSION, values, resolvedTokens: sizingTokens(values) }) as SizingStudy;
}

/** One document owns both the scale and its spacing assignments. Legacy envelopes stay readable. */
export function createSizeSpaceStudy(id: string, name: string, sizing: SizingConfiguration, spacing: SpacingConfiguration): SizingStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "sizing", name: name.trim(),
    generatorVersion: SIZE_SPACE_GENERATOR_VERSION, values: { ...sizing, spacing }, resolvedTokens: sizingTokens(sizing) }) as SizingStudy;
}

/** A combined system always supplies spacing; legacy snapshots retain their separate scheme. */
export function spacingForSizing(sizing?: SizingStudy, legacy?: SpacingStudy): SpacingStudy | undefined {
  return sizing?.values.spacing ? createSpacingStudy(sizing.id, sizing.name, sizing.values.spacing) : legacy;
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

export function createSurfacesStudy(id: string, name: string, values: SurfacesConfiguration): SurfacesStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "surface-treatment", name: name.trim(),
    generatorVersion: SURFACES_GENERATOR_VERSION, values, resolvedTokens: [] }) as SurfacesStudy;
}

export function createDensityStudy(id: string, name: string, values: DensityConfiguration): DensityStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "density", name: name.trim(),
    generatorVersion: DENSITY_GENERATOR_VERSION, values, resolvedTokens: [] }) as DensityStudy;
}

export function createGridsStudy(id: string, name: string, values: GridsConfiguration): GridsStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "grids", name, generatorVersion: GRIDS_GENERATOR_VERSION, values, resolvedTokens: [] }) as GridsStudy;
}
export function createContainersStudy(id: string, name: string, values: ContainersConfiguration): ContainersStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "containers", name, generatorVersion: CONTAINERS_GENERATOR_VERSION, values, resolvedTokens: [] }) as ContainersStudy;
}

export function createGradientsStudy(id: string, name: string, values: GradientsConfiguration): GradientsStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "gradients", name, generatorVersion: GRADIENTS_GENERATOR_VERSION, values, resolvedTokens: [] }) as GradientsStudy;
}

export function createAlignmentStudy(id: string, name: string, values: AlignmentConfiguration): AlignmentStudy {
  return readFormStudy({ schemaVersion: 1, id, setting: "alignment", name, generatorVersion: ALIGNMENT_GENERATOR_VERSION, values, resolvedTokens: [] }) as AlignmentStudy;
}

/** A design uses one sizing scale for every selected alias scheme. */
export function formSizingIssues(forms: readonly FormStudyDocument[]) {
  const sizing = forms.find(form => form.setting === "sizing");
  const spacing = spacingForSizing(sizing, forms.find(form => form.setting === "spacing"));
  return forms.flatMap<{ setting: FormSettingId; message: string }>(form => {
    if (form.setting === "grids" || form.setting === "containers") {
      const missing = missingLayoutTokens(form.setting === "grids" ? form.values.gutter : form.values.padding, sizing?.resolvedTokens ?? []);
      return missing.length ? [{ setting: form.setting, message: `Choose a Size & Space system containing ${missing.join(", ")} required by ${FORM_SETTING_LABELS[form.setting]}.` }] : [];
    }
    if (form.setting === "alignment" || form.setting === "gradients" || form.setting === "density" || form.setting === "sizing" || form.setting === "interaction-states" || form.setting === "surface-treatment") return [];
    if (form.setting === "buttons") {
      const missing = resolveButtons(form.values, sizing?.resolvedTokens ?? [], spacing?.values).missing;
      return missing.length ? [{ setting: form.setting, message: `Choose a Size & Space system containing ${missing.join(", ")} required by Buttons, or override spacing in the button editor.` }] : [];
    }
    if (form.setting === "borders") {
      const missing = resolveBorders(form.values, sizing?.resolvedTokens ?? []).missing;
      if (!missing.length) return [];
      return [{ setting: form.setting, message: !sizing ? "Choose a Size & Space system to apply the sizing tokens in this borders scheme."
        : `This Size & Space system has no ${missing.join(", ")} required by Borders. Choose another scale or edit the borders scheme.` }];
    }
    if (!sizing) return [{ setting: form.setting, message: `Choose a Size & Space system to apply this ${form.setting} scheme.` }];
    const missing = form.setting === "spacing" ? resolveSpacing(form.values, sizing.resolvedTokens).missing : resolveRadii(form.values, sizing.resolvedTokens).missing;
    return missing.length ? [{ setting: form.setting, message: `This Size & Space system has no ${missing.join(", ")} required by ${FORM_SETTING_LABELS[form.setting]}. Choose another scale or edit the ${form.setting} scheme.` }] : [];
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
  if (data.setting === "alignment" && data.generatorVersion === ALIGNMENT_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Alignment stores positions, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "alignment", generatorVersion: ALIGNMENT_GENERATOR_VERSION, values: readAlignmentConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "gradients" && data.generatorVersion === GRADIENTS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Gradients store palette positions, not copied colors.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "gradients", generatorVersion: GRADIENTS_GENERATOR_VERSION, values: readGradientsConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "grids" && data.generatorVersion === GRIDS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Grids store settings and token references, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "grids", generatorVersion: GRIDS_GENERATOR_VERSION, values: readGridsConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "containers" && data.generatorVersion === CONTAINERS_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Containers store settings and token references, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "containers", generatorVersion: CONTAINERS_GENERATOR_VERSION, values: readContainersConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "density" && data.generatorVersion === DENSITY_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Density stores a preset, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "density", generatorVersion: DENSITY_GENERATOR_VERSION,
      values: readDensityConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "buttons" && [BUTTONS_GENERATOR_VERSION, "buttons-v1"].includes(String(data.generatorVersion))) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Buttons store size references, not copied tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "buttons", generatorVersion: data.generatorVersion as string,
      values: readButtonsConfiguration(data.values), resolvedTokens: [] };
  }
  if (data.setting === "surface-treatment" && data.generatorVersion === SURFACES_GENERATOR_VERSION) {
    if (!Array.isArray(data.resolvedTokens) || data.resolvedTokens.length) throw new Error("Surfaces store palette-relative treatments, not sizing tokens.");
    return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "surface-treatment", generatorVersion: SURFACES_GENERATOR_VERSION,
      values: readSurfacesConfiguration(data.values), resolvedTokens: [] };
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
  if (data.setting !== "sizing" || ![SIZING_GENERATOR_VERSION, SIZE_SPACE_GENERATOR_VERSION].includes(String(data.generatorVersion))) {
    throw new Error("This Form study requires a newer version of Nuance.");
  }
  const values = data.values as SizingStudy["values"] | undefined;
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
  const spacing = values.spacing === undefined && data.generatorVersion === SIZING_GENERATOR_VERSION ? undefined : readSpacingConfiguration(values.spacing);
  if (spacing && resolveSpacing(spacing, resolvedTokens).missing.length) throw new Error("Size & Space mappings must use tokens in their own scale.");
  return { schemaVersion: 1, id: data.id, name: data.name.trim(), setting: "sizing", generatorVersion: data.generatorVersion as string,
    values: { maxSize: values.maxSize, precision: values.precision, steps: values.steps,
      points: [...values.points], positions: [...values.positions], ...(spacing ? { spacing } : {}) }, resolvedTokens };
}

export function serializeFormStudy(study: FormStudyDocument): string { return JSON.stringify(readFormStudy(study)); }
export function deserializeFormStudy(text: string): FormStudyDocument { return readFormStudy(JSON.parse(text)); }
