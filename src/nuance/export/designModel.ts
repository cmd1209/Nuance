import { gradientSurface } from "../domain/gradients";
import { SURFACE_SLOTS } from "../domain/surfaces";
import { readDesign, type DesignDocument } from "../domain/designs";
import { resolveDesignSystem, scopeDesignSurface } from "../domain/designSystem";
import { SURFACE_VARIANTS } from "../domain/surfaces";
import { colorSpectrum } from "../domain/colorSpectrum";
import { buttonOptions, buttonReferences, BUTTON_METRICS, isSpacingReference } from "../domain/buttons";
import { typefaceById, type Typeface } from "../domain/typefaces";
import type { DesignColorReference, DesignColorRole } from "../domain/designColors";

export type ExportTokenType = "color" | "dimension" | "number" | "fontFamily" | "fontWeight" | "strokeStyle";
export interface ExportToken { path: string; type: ExportTokenType; value: string | number | string[]; alias?: string; description?: string }
export interface ExportFont { family: string; weight: number; faceWeight: string; url: string; license: Typeface["license"] }
export interface DesignExportModel { design: DesignDocument; tokens: ExportToken[]; fonts: ExportFont[]; hasButtons: boolean }
const kebab = (value: string) => value.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

/** A pure export boundary. Source references and resolved values travel together through every adapter. */
export function createDesignExportModel(raw: unknown): DesignExportModel {
  const design = readDesign(raw);
  const sizing = design.forms.find(form => form.setting === "sizing"), spacing = design.forms.find(form => form.setting === "spacing");
  const radii = design.forms.find(form => form.setting === "radii"), borders = design.forms.find(form => form.setting === "borders");
  const buttons = design.forms.find(form => form.setting === "buttons"), interactions = design.forms.find(form => form.setting === "interaction-states");
  const alignment = design.forms.find(form => form.setting === "alignment");
  const gradients = design.forms.find(form => form.setting === "gradients");
  const surfaces = design.forms.find(form => form.setting === "surface-treatment");
  const grids = design.forms.find(form => form.setting === "grids"), containers = design.forms.find(form => form.setting === "containers");
  const system = resolveDesignSystem({ alignment, gradients, grids, containers, density: design.density, composition: design.color, colorSettings: design.colorSettings, sizing, spacing, radii, borders, buttons, interactions, surfaces });
  const tokens: ExportToken[] = [], fonts: ExportFont[] = [];
  const add = (path: string, type: ExportTokenType, value: ExportToken["value"], alias?: string, description?: string) => tokens.push({ path, type, value, ...(alias ? { alias } : {}), ...(description ? { description } : {}) });
  const sizeRef = (reference?: string) => reference?.startsWith("size-") && sizing?.resolvedTokens.some(token => token.name === reference) ? `size.${reference}` : undefined;
  const paletteRef = (reference?: DesignColorReference) => {
    if (!reference || "fixed" in reference) return undefined;
    const index = design.color.colors.findIndex(color => color.id === reference.colorId);
    return index < 0 ? undefined : `palette.color-${index + 1}.${reference.step}`;
  };
  design.color.colors.forEach((color, index) => {
    const path = `palette.color-${index + 1}`, spectrum = colorSpectrum(color.hex);
    add(`${path}.original`, "color", color.hex, undefined, color.name || `Original palette color ${index + 1}`);
    spectrum.shades.forEach(shade => add(`${path}.${shade.step}`, "color", shade.hex, shade.original ? `${path}.original` : undefined));
  });
  const role = (name: DesignColorRole, value: string, automaticAlias?: string) => {
    const reference = design.colorSettings?.roles[name];
    const original = design.color.colors.findIndex(color => color.hex.toLowerCase() === value.toLowerCase());
    add(`color.${kebab(name)}`, "color", value, paletteRef(reference) ?? (!reference ? automaticAlias ?? (original >= 0 ? `palette.color-${original + 1}.original` : undefined) : undefined));
  };
  const colors = system.colors;
  role("background", colors.background); role("surface", colors.surface); role("text", colors.ink); role("muted", colors.muted);
  role("accent", colors.accent); role("onAccent", colors.accentInk);
  role("border", system.borders.color, borders?.values.colorRole === "accent" ? "color.accent" : borders?.values.colorRole === "text" ? "color.text" : undefined);
  role("secondary", system.variants.secondary.background, "color.surface"); role("onSecondary", system.variants.secondary.foreground, "color.text");
  role("actionText", system.variants.ghost.foreground, "color.text");
  role("hover", system.variants.primary.hover); role("active", system.variants.primary.active);
  role("secondaryHover", system.variants.secondary.hover); role("secondaryActive", system.variants.secondary.active);
  role("focus", system.interactions.focus); add("color.transparent", "color", "transparent");
  if (surfaces) for (const variant of SURFACE_VARIANTS) {
    const surface = system.surfaces[variant], scoped = scopeDesignSurface(system, variant);
    for (const role of ["background", "heading", "text", "muted", "border"] as const)
      add(`surface.${variant}.${role}`, "color", surface[role], role === "heading" ? `surface.${variant}.text` : undefined);
    add(`surface.${variant}.focus`, "color", scoped.interactions.focus);
    if (buttons) for (const name of ["outline", "ghost", "link"] as const) {
      const style = scoped.variants[name];
      add(`surface.${variant}.button.${name}.text`, "color", style.foreground);
      add(`surface.${variant}.button.${name}.hover`, "color", style.hover);
      add(`surface.${variant}.button.${name}.pressed`, "color", style.active);
    }
  }
  if (system.alignment) {
    const position = { start: 0, center: 0.5, end: 1 };
    add("alignment.horizontal-position", "number", position[system.alignment.horizontal], undefined, "Normalized content position: start 0, center 0.5, end 1.");
    add("alignment.vertical-position", "number", position[system.alignment.vertical], undefined, "Normalized content position: top 0, middle 0.5, bottom 1.");
  }
  if (system.gradient) {
    add("gradient.angle", "number", system.gradient.angle, undefined, "Angle in degrees.");
    add("gradient.center-x", "number", system.gradient.x / 100); add("gradient.center-y", "number", system.gradient.y / 100);
    system.gradient.stops.forEach((stop, index) => {
      add(`gradient.stop-${index + 1}.color`, "color", stop.hex, `palette.color-${stop.paletteIndex + 1}.original`);
      add(`gradient.stop-${index + 1}.position`, "number", stop.position / 100);
      add(`gradient.stop-${index + 1}.opacity`, "number", stop.opacity / 100);
    });
    for (const slot of SURFACE_SLOTS.filter(slot => system.gradient!.assignments[slot.id])) {
      const variant = system.surfaceConfiguration.assignments[slot.id];
      const applied = gradientSurface(system.gradient, system.surfaces[variant]);
      const path = `gradient.${slot.id}`, surface = applied.surface;
      add(`${path}.background`, "color", system.surfaces[variant].background);
      add(`${path}.text`, "color", surface.text); add(`${path}.border`, "color", surface.border);
      add(`${path}.scrim-color`, "color", applied.overlay); add(`${path}.scrim-opacity`, "number", applied.scrim);
      const scoped = scopeDesignSurface(system, variant, surface);
      if (buttons) for (const name of ["outline", "ghost", "link"] as const) {
        add(`${path}.button.${name}.text`, "color", scoped.variants[name].foreground, `${path}.text`);
        add(`${path}.button.${name}.hover`, "color", scoped.variants[name].hover);
        add(`${path}.button.${name}.pressed`, "color", scoped.variants[name].active);
      }
    }
  }
  sizing?.resolvedTokens.forEach(token => add(`size.${token.name}`, "dimension", token.value));
  const spaces = { "gap-size-01": system.spacing.small, "gap-size-02": system.spacing.gap, "gap-size-03": system.spacing.layout,
    "padding-card": system.spacing.padding, "padding-section": system.spacing.section };
  Object.entries(spaces).forEach(([name, value]) => add(`space.${name}`, "dimension", value, sizeRef(system.layoutSpacingReferences?.[name as keyof typeof spaces])));
  const layoutAlias = (reference: string) => reference.startsWith("size-") ? sizeRef(reference) : `space.${reference}`;
  if (system.grid && grids) {
    add("grid.columns", "number", system.grid.columns); add("grid.tablet-columns", "number", system.grid.tabletColumns); add("grid.mobile-columns", "number", system.grid.mobileColumns);
    add("grid.gutter", "dimension", system.grid.gap, layoutAlias(grids.values.gutter));
    add("grid.tablet-breakpoint", "dimension", 800); add("grid.mobile-breakpoint", "dimension", 480);
  }
  if (system.container && containers) {
    add("container.max-width", "dimension", system.container.maxWidth);
    add("container.padding", "dimension", system.container.inset, layoutAlias(containers.values.padding));
  }
  add("space.control-height", "dimension", system.spacing.control);
  (["control", "card", "panel"] as const).forEach((name, index) => {
    add(`radius.${name}`, "dimension", system.radii[name], sizeRef(radii?.values[`radius-size-0${index + 1}` as keyof typeof radii.values]));
    add(`border.${name}`, "dimension", system.borders[name], sizeRef(borders?.values.widths[`border-size-0${index + 1}` as keyof typeof borders.values.widths]));
  });
  add("border.feature", "dimension", system.borders.feature, borders ? "border.card" : undefined);
  add("border.style", "strokeStyle", system.borders.style);
  add("state.focus-width", "dimension", system.interactions.focusWidth);
  add("state.focus-offset", "dimension", system.interactions.focusOffset);
  add("state.disabled-opacity", "number", system.interactions.disabledOpacity);
  add("state.hover-strength", "number", system.behavior.hoverStrength / 100);
  add("state.pressed-strength", "number", system.behavior.activeStrength / 100);
  const bodyFont = typefaceById(design.typeface.fontId);
  const bodyWeight = design.typography?.body?.weight ?? design.typeface.fontWeight ?? bodyFont.loading.specimenWeight;
  for (const name of ["body", "headings"] as const) {
    const selection = name === "headings" ? design.headingTypeface ?? design.typeface : design.typeface;
    const font = typefaceById(selection.fontId), style = design.typography?.[name];
    const weight = style?.weight ?? (name === "headings" && !design.headingTypeface ? bodyWeight : selection.fontWeight ?? font.loading.specimenWeight);
    const fallback = font.classification === "serif" ? ["Georgia", "Times New Roman", "serif"] : font.classification === "monospace" ? ["Courier New", "Courier", "monospace"] : ["Arial", "Helvetica", "sans-serif"];
    add(`type.${name}.family`, "fontFamily", [font.family, ...fallback]);
    add(`type.${name}.weight`, "fontWeight", weight);
    if (style?.sizeToken) add(`type.${name}.size`, "dimension", sizing!.resolvedTokens.find(token => token.name === style.sizeToken)!.value, sizeRef(style.sizeToken));
    if (style?.lineHeight !== undefined) add(`type.${name}.line-height`, "number", style.lineHeight);
    if (style?.letterSpacing !== undefined) add(`type.${name}.tracking`, "number", style.letterSpacing, undefined, "Letter spacing as an em multiplier.");
    const extra = font.loading.additionalFaces?.find(face => face.weight === weight);
    const face = { family: font.family, weight, faceWeight: extra ? String(extra.weight) : font.loading.weight, url: extra?.assetUrl ?? font.upstream.assetUrl, license: font.license };
    if (!fonts.some(item => item.family === face.family && item.url === face.url && item.faceWeight === face.faceWeight)) fonts.push(face);
  }
  if (buttons) {
    const references = buttonReferences(buttons.values);
    buttonOptions(buttons.values).sizes.forEach(size => BUTTON_METRICS.forEach(metric => {
      const reference = references.sizes[size][metric.id];
      // Button aliases retain their source dimensions when layout spacing changes.
      const alias = isSpacingReference(reference)
        ? design.density && design.density !== "comfortable" ? sizeRef(system.spacingSource?.values[reference]) : `space.${reference}`
        : sizeRef(reference);
      add(`button.size.${size}.${kebab(metric.id)}`, "dimension", system.buttonSizes[size][metric.id], alias);
    }));
    add("button.radius", "dimension", system.radii.control, "radius.control");
    buttonOptions(buttons.values).variants.forEach(variant => {
      const value = system.variants[variant], path = `button.variant.${variant}`;
      const foreground = variant === "primary" ? "color.on-accent" : variant === "secondary" ? "color.on-secondary" : "color.action-text";
      add(`${path}.fill`, "color", value.background, variant === "primary" ? "color.accent" : variant === "secondary" ? "color.secondary" : "color.transparent");
      add(`${path}.text`, "color", value.foreground, foreground);
      add(`${path}.hover`, "color", value.hover, variant === "primary" ? "color.hover" : variant === "secondary" ? "color.secondary-hover" : undefined);
      add(`${path}.pressed`, "color", value.active, variant === "primary" ? "color.active" : variant === "secondary" ? "color.secondary-active" : undefined);
      add(`${path}.hover-text`, "color", value.hoverInk, foreground); add(`${path}.pressed-text`, "color", value.activeInk, foreground);
      add(`${path}.border-width`, "dimension", value.borderWidth, variant === "outline" && borders ? "border.control" : undefined);
      add(`${path}.border-color`, "color", value.borderColor, "color.border");
      add(`${path}.border-style`, "strokeStyle", value.borderStyle, "border.style");
    });
  }
  const model = { design, tokens, fonts, hasButtons: !!buttons };
  validateExportModel(model);
  return model;
}

/** Catch reference drift before any format can ship a broken system. */
export function validateExportModel(model: DesignExportModel) {
  const byPath = new Map(model.tokens.map(token => [token.path, token]));
  if (byPath.size !== model.tokens.length) throw new Error("Duplicate export token names.");
  const normalized = (value: ExportToken["value"]) => typeof value === "string" && value.startsWith("#") ? value.toUpperCase() : value;
  for (const token of model.tokens) {
    const seen = new Set([token.path]);
    let target = token;
    while (target.alias) {
      const next = byPath.get(target.alias);
      if (!next || next.type !== token.type || seen.has(next.path)) throw new Error(`Invalid export reference: ${target.alias}`);
      seen.add(next.path); target = next;
    }
    if (JSON.stringify(normalized(token.value)) !== JSON.stringify(normalized(target.value))) throw new Error(`Export value differs from its reference: ${token.path}`);
  }
}
