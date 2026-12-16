import { resolveAlignment } from "../domain/alignment";
import { SURFACE_SLOTS } from "../domain/surfaces";
import { BUTTON_SIZES, BUTTON_VARIANTS } from "../domain/buttons";
import { SURFACE_VARIANTS } from "../domain/surfaces";
import type { DesignExportModel, ExportToken } from "./designModel";

export interface ExportFile { name: string; content: string }
export const DESIGN_EXPORT_FORMATS = [
  { id: "css", label: "CSS", description: "Custom properties, fonts and selected button styles. ZIP package." },
  { id: "tailwind", label: "Tailwind v4", description: "A Tailwind theme adapter with the same tokens and button styles. ZIP package." },
  { id: "tokens", label: "Tokens JSON", description: "Portable DTCG 2025.10 tokens with references." },
  { id: "project", label: "Nuance JSON", description: "The full project, including curves, sources and overrides. For backup and future import." },
] as const;
export type DesignExportFormat = typeof DESIGN_EXPORT_FORMATS[number]["id"];
export const tokenVariable = (path: string) => `--nuance-${path.replace(/\./g, "-")}`;
const cssReference = (path: string) => `var(${tokenVariable(path)})`;
const cssString = (value: string) => JSON.stringify(value).replace(/</g, "\\3c ");
const cssComment = (value: string) => value.replace(/\*\//g, "* /").replace(/[\r\n]/g, " ");
const header = (model: DesignExportModel) => `/* ${cssComment(model.design.name)} — exported from Nuance. */\n`;

export function tokenCssValue(token: ExportToken): string {
  if (token.alias) return cssReference(token.alias);
  if (token.type === "dimension") return `${token.value}px`;
  if (token.type === "fontFamily") return (token.value as string[]).map(name => ["sans-serif", "serif", "monospace"].includes(name) ? name : cssString(name)).join(", ");
  if (token.path.endsWith(".tracking")) return `${token.value}em`;
  return String(token.value);
}

export function exportTokensCss(model: DesignExportModel): string {
  const lines = model.tokens.map(token => `    ${tokenVariable(token.path)}: ${tokenCssValue(token)};`);
  const has = (path: string) => model.tokens.some(token => token.path === path);
  const typography = (role: "body" | "headings") => [
    `    font-family: ${cssReference(`type.${role}.family`)};`, `    font-weight: ${cssReference(`type.${role}.weight`)};`,
    ...([['size', 'font-size'], ['line-height', 'line-height'], ['tracking', 'letter-spacing']] as const)
      .flatMap(([key, property]) => has(`type.${role}.${key}`) ? [`    ${property}: ${cssReference(`type.${role}.${key}`)};`] : []),
  ].join("\n");
  return `${header(model)}@import "./fonts.css";\n\n:root {\n${lines.join("\n")}\n}\n\n.nuance-system {\n    background: ${cssReference("color.background")};\n    color: ${cssReference("color.text")};\n${typography("body")}\n}\n\n.nuance-heading {\n${typography("headings")}\n}\n${exportSurfacesCss(model)}${exportGradientsCss(model)}${exportLayoutCss(model)}${exportAlignmentCss(model)}`;
}

function exportAlignmentCss(model: DesignExportModel): string {
  const configuration = model.design.forms.find(form => form.setting === "alignment")?.values;
  if (!configuration) return "";
  const alignment = resolveAlignment(configuration);
  return `\n:root {\n    --nuance-alignment-text: ${alignment.textAlign};\n    --nuance-alignment-items: ${alignment.items};\n    --nuance-alignment-content: ${alignment.content};\n}\n.nuance-alignment {\n    display: flex;\n    flex-direction: column;\n    align-items: var(--nuance-alignment-items);\n    justify-content: var(--nuance-alignment-content);\n    text-align: var(--nuance-alignment-text);\n    min-width: 0;\n}\n.nuance-alignment > * { max-width: 100%; }\n`;
}

function exportGradientsCss(model: DesignExportModel): string {
  const recipe = model.design.forms.find(form => form.setting === "gradients")?.values;
  if (!recipe) return "";
  const percent = (path: string) => `calc(${cssReference(path)} * 100%)`;
  const stops = recipe.stops.map((_, index) => {
    const path = `gradient.stop-${index + 1}`;
    return `color-mix(in srgb, ${cssReference(`${path}.color`)} ${percent(`${path}.opacity`)}, transparent) ${percent(`${path}.position`)}`;
  }).join(", ");
  const image = recipe.type === "linear" ? `linear-gradient(calc(${cssReference("gradient.angle")} * 1deg), ${stops})`
    : `radial-gradient(ellipse at ${percent("gradient.center-x")} ${percent("gradient.center-y")}, ${stops})`;
  let css = `\n:root { --nuance-gradient-image: ${image}; }\n.nuance-gradient { background-image: var(--nuance-gradient-image); }\n`;
  for (const slot of SURFACE_SLOTS.filter(slot => recipe.assignments[slot.id])) {
    const path = `gradient.${slot.id}`, selector = `.nuance-gradient--${slot.id}`;
    const scrim = `color-mix(in srgb, ${cssReference(`${path}.scrim-color`)} ${percent(`${path}.scrim-opacity`)}, transparent)`;
    css += `\n${selector} {\n    --surface-heading: ${cssReference(`${path}.text`)};\n    --surface-text: ${cssReference(`${path}.text`)};\n    --surface-muted: ${cssReference(`${path}.text`)};\n    --surface-border: ${cssReference(`${path}.border`)};\n    background-color: ${cssReference(`${path}.background`)};\n    background-image: linear-gradient(${scrim}, ${scrim}), var(--nuance-gradient-image);\n    color: var(--surface-text);\n    border-color: var(--surface-border);\n}\n${selector} :is(h1, h2, h3) { color: var(--surface-heading); }\n${selector} .nuance-muted { color: var(--surface-muted); }\n`;
    if (model.hasButtons) {
      for (const name of ["outline", "ghost", "link"]) css += `\n${selector} .nuance-button--${name} {\n    --button-text: ${cssReference(`${path}.button.${name}.text`)};\n    --button-hover-text: ${cssReference(`${path}.button.${name}.text`)};\n    --button-pressed-text: ${cssReference(`${path}.button.${name}.text`)};\n    --button-hover: ${cssReference(`${path}.button.${name}.hover`)};\n    --button-pressed: ${cssReference(`${path}.button.${name}.pressed`)};\n    --button-border-color: var(--surface-border);\n}\n`;
      css += `${selector} .nuance-button:focus-visible { outline-color: var(--surface-text); }\n`;
    }
  }
  return css;
}

function exportLayoutCss(model: DesignExportModel): string {
  const grid = model.design.forms.find(form => form.setting === "grids");
  const container = model.design.forms.find(form => form.setting === "containers");
  let css = "";
  if (container) css += `\n.nuance-container {\n    box-sizing: border-box;\n    width: 100%;\n    max-width: ${container.values.mode === "fluid" ? "none" : cssReference("container.max-width")};\n    margin-inline: ${container.values.alignment === "start" ? "0 auto" : "auto"};\n    padding-inline: min(${cssReference("container.padding")}, 10%);\n    container: nuance-layout / inline-size;\n}\n`;
  if (grid) css += `\n.nuance-grid-frame { container: nuance-layout / inline-size; }\n.nuance-grid {\n    display: grid;\n    grid-template-columns: repeat(${cssReference("grid.columns")}, minmax(0, 1fr));\n    gap: ${cssReference("grid.gutter")};\n}\n.nuance-grid > * { min-width: 0; }\n@container nuance-layout (max-width: 800px) {\n    .nuance-grid { grid-template-columns: repeat(${cssReference("grid.tablet-columns")}, minmax(0, 1fr)); }\n}\n@container nuance-layout (max-width: 480px) {\n    .nuance-grid { grid-template-columns: repeat(${cssReference("grid.mobile-columns")}, minmax(0, 1fr)); }\n}\n`;
  return css;
}

function exportSurfacesCss(model: DesignExportModel): string {
  if (!model.tokens.some(token => token.path === "surface.base.background")) return "";
  const classes = SURFACE_VARIANTS.map(variant => {
    const path = `surface.${variant}`;
    const properties = ["background", "heading", "text", "muted", "border", "focus"].map(role => `    --surface-${role}: ${cssReference(`${path}.${role}`)};`);
    if (model.hasButtons) for (const name of ["outline", "ghost", "link"]) for (const state of ["text", "hover", "pressed"])
      properties.push(`    --surface-button-${name}-${state}: ${cssReference(`${path}.button.${name}.${state}`)};`);
    return `\n.nuance-surface--${variant} {\n${properties.join("\n")}\n    background: var(--surface-background);\n    color: var(--surface-text);\n    border-color: var(--surface-border);\n}\n`;
  }).join("");
  const selector = `:is(${SURFACE_VARIANTS.map(variant => `.nuance-surface--${variant}`).join(", ")})`;
  const shared = `\n${selector} :is(h1, h2, h3) { color: var(--surface-heading); }\n${selector} .nuance-muted { color: var(--surface-muted); }\n`;
  if (!model.hasButtons) return classes + shared;
  return classes + shared + ["outline", "ghost", "link"].map(name => `\n${selector} .nuance-button--${name} {\n    --button-text: var(--surface-button-${name}-text);\n    --button-hover-text: var(--surface-button-${name}-text);\n    --button-pressed-text: var(--surface-button-${name}-text);\n    --button-hover: var(--surface-button-${name}-hover);\n    --button-pressed: var(--surface-button-${name}-pressed);\n    --button-border-color: var(--surface-border);\n}\n`).join("")
    + `\n${selector} .nuance-button:focus-visible { outline-color: var(--surface-focus); }\n`;
}

export function exportFontsCss(model: DesignExportModel): string {
  return header(model) + model.fonts.map(font => `\n/* ${cssComment(font.family)} · ${cssComment(font.license.spdx)} · ${cssComment(font.license.url)} */\n@font-face {\n    font-family: ${cssString(font.family)};\n    src: url(${cssString(font.url)}) format("woff2");\n    font-style: normal;\n    font-weight: ${font.faceWeight};\n    font-display: swap;\n}\n`).join("");
}

export function exportButtonsCss(model: DesignExportModel): string {
  if (!model.hasButtons) return "";
  const defaultAssignments = (size: string) => ([['height', 'height'], ['padding-x', 'padding-x'], ['padding-y', 'padding-y'], ['gap', 'gap'], ['font-size', 'font-size']] as const)
    .map(([property, token]) => `    --button-${property}: ${cssReference(`button.size.${size}.${token}`)};`).join("\n");
  const variants = BUTTON_VARIANTS.filter(variant => model.tokens.some(token => token.path === `button.variant.${variant}.fill`));
  const declarations = variants.map(variant => {
    const path = `button.variant.${variant}`;
    return `.nuance-button--${variant} {\n` + ['fill', 'text', 'hover', 'pressed', 'hover-text', 'pressed-text', 'border-width', 'border-color', 'border-style']
      .map(name => `    --button-${name}: ${cssReference(`${path}.${name}`)};`).join("\n") + "\n}\n";
  }).join("\n");
  const linkStyle = variants.includes("link") ? ".nuance-button--link {\n    text-decoration: underline;\n    text-underline-offset: 0.2em;\n}\n\n" : "";
  return `${header(model)}.nuance-button {\n${defaultAssignments("medium")}\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    box-sizing: border-box;\n    gap: var(--button-gap);\n    min-height: var(--button-height);\n    max-width: 100%;\n    padding: var(--button-padding-y) var(--button-padding-x);\n    border: var(--button-border-width, 0px) var(--button-border-style, solid) var(--button-border-color, transparent);\n    border-radius: ${cssReference("button.radius")};\n    background: var(--button-fill, transparent);\n    color: var(--button-text, ${cssReference("color.text")});\n    font-family: ${cssReference("type.body.family")};\n    font-size: var(--button-font-size);\n    font-weight: ${cssReference("type.body.weight")};\n    line-height: 1.4;\n    text-align: center;\n    cursor: pointer;\n}\n\n${BUTTON_SIZES.filter(size => model.tokens.some(token => token.path === `button.size.${size}.height`)).map(size => `.nuance-button--${size} {\n${defaultAssignments(size)}\n}\n`).join("\n")}\n${declarations}\n${linkStyle}.nuance-button--icon {\n    min-width: var(--button-height);\n    padding-inline: var(--button-padding-y);\n}\n\n.nuance-button__content {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: inherit;\n}\n\n.nuance-button svg {\n    flex: none;\n    width: 1em;\n    height: 1em;\n}\n\n.nuance-button:not(:disabled):not([aria-disabled="true"]):not([aria-busy="true"]):hover {\n    background: var(--button-hover);\n    color: var(--button-hover-text);\n}\n\n.nuance-button:not(:disabled):not([aria-disabled="true"]):not([aria-busy="true"]):active {\n    background: var(--button-pressed);\n    color: var(--button-pressed-text);\n}\n\n.nuance-button:focus-visible {\n    outline: ${cssReference("state.focus-width")} solid ${cssReference("color.focus")};\n    outline-offset: ${cssReference("state.focus-offset")};\n}\n\n.nuance-button:disabled:not([aria-busy="true"]),\n.nuance-button[aria-disabled="true"]:not([aria-busy="true"]) {\n    opacity: ${cssReference("state.disabled-opacity")};\n    cursor: default;\n}\n\n.nuance-button[aria-busy="true"] {\n    position: relative;\n    cursor: progress;\n}\n\n.nuance-button[aria-busy="true"] > .nuance-button__content {\n    opacity: 0;\n}\n\n.nuance-button[aria-busy="true"]::after {\n    position: absolute;\n    width: 1em;\n    height: 1em;\n    box-sizing: border-box;\n    border: 2px solid currentColor;\n    border-right-color: transparent;\n    border-radius: 50%;\n    content: "";\n    animation: nuance-button-spin 1s linear infinite;\n}\n\n@keyframes nuance-button-spin {\n    to {\n        transform: rotate(360deg);\n    }\n}\n\n@media (prefers-reduced-motion: reduce) {\n    .nuance-button[aria-busy="true"]::after {\n        animation: none;\n    }\n}\n`;
}

export function exportTailwindCss(model: DesignExportModel): string {
  const declarations = model.tokens.flatMap(token => {
    const [group, ...parts] = token.path.split(".");
    let theme: string | undefined;
    if (group === "color" || group === "palette") theme = `color-nuance-${group === "palette" ? "palette-" : ""}${parts.join("-")}`;
    if (group === "size" || group === "space") theme = `spacing-nuance-${parts.join("-")}`;
    if (group === "radius") theme = `radius-nuance-${parts.join("-")}`;
    if (group === "type") {
      const [role, property] = parts;
      theme = property === "family" ? `font-nuance-${role}` : property === "weight" ? `font-weight-nuance-${role}-weight`
        : property === "size" ? `text-nuance-${role}` : property === "tracking" ? `tracking-nuance-${role}` : property === "line-height" ? `leading-nuance-${role}` : undefined;
    }
    return theme ? [`    --${theme}: ${cssReference(token.path)};`] : [];
  });
  return `${header(model)}@import "tailwindcss";\n@import "./tokens.css";\n${model.hasButtons ? '@import "./buttons.css";\n' : ''}\n@theme inline {\n${declarations.join("\n")}\n}\n`;
}

/** DTCG 2025.10: dimensions carry units, colors carry sRGB channels, aliases remain aliases. */
export function exportTokensJson(model: DesignExportModel): string {
  const root: Record<string, unknown> = { $description: `Design tokens for ${model.design.name}`, $extensions: { "app.nuance": { version: 1, dtcgVersion: "2025.10" } } };
  for (const token of model.tokens) {
    const path = token.path.split(".");
    let group = root;
    for (const key of path.slice(0, -1)) { group[key] ??= {}; group = group[key] as Record<string, unknown>; }
    let value: unknown = token.value;
    if (token.alias) value = `{${token.alias}}`;
    else if (token.type === "dimension") value = { value: token.value, unit: "px" };
    else if (token.type === "color") value = token.value === "transparent" ? { colorSpace: "srgb", components: [0, 0, 0], alpha: 0 }
      : { colorSpace: "srgb", components: [1, 3, 5].map(index => parseInt(String(token.value).slice(index, index + 2), 16) / 255), alpha: 1, hex: token.value };
    group[path[path.length - 1]] = { $type: token.type, $value: value, ...(token.description ? { $description: token.description } : {}) };
  }
  return JSON.stringify(root, null, 2) + "\n";
}

export function exportReadme(model: DesignExportModel, format: "css" | "tailwind"): string {
  return `# ${model.design.name.replace(/[\r\n]/g, " ")}\n\nExported from Nuance. Token aliases, pixel overrides and all selected button sizes/states match the resolved design.\n\n## Setup\n\n` +
    (format === "css" ? 'Import `system.css` into your application stylesheet. Apply `nuance-system` to a wrapper and `nuance-heading` to headings where wanted.\n'
      : 'Use `tailwind.css` as your Tailwind v4 CSS entry point. Install Tailwind through your framework’s official v4 integration. This is a theme adapter, not a compiled Tailwind stylesheet or a v3 configuration.\n\nExample utilities: `bg-nuance-background text-nuance-text font-nuance-body p-nuance-padding-card rounded-nuance-control`.\n') +
    '\n`tokens.css` contains namespaced custom properties and imports `fonts.css`. There are no global body or heading resets. Typography sizes, line heights and tracking are exported only when assigned in Design; local landing/dashboard template sizes are not system tokens.\n' +
    (model.design.forms.some(form => form.setting === "grids" || form.setting === "containers")
      ? '\n## Layout\n\nUse `nuance-container` on a content wrapper when a Containers scheme is selected. It supplies contained/fluid width, alignment and side padding, capped at 10% on narrow screens.\n\nFor a Grids scheme, place `nuance-grid` inside `nuance-grid-frame` (or inside `nuance-container`). Columns respond to the wrapper width: medium at 800px and below, narrow at 480px and below. Spacing aliases retain the chosen density; exact sizing references retain their scale values.\n\n```html\n<div class="nuance-container nuance-grid-frame">\n  <div class="nuance-grid"><article>First card</article><article>Second card</article></div>\n</div>\n```\n' : '') +
    (model.design.forms.some(form => form.setting === "gradients") ? '\n## Gradients\n\nUse `nuance-gradient` for the raw recipe. Use the exported `nuance-gradient--hero`, `--cards`, or other enabled section class for paired text colors and a readability overlay. Stop colors reference the selected palette. Nuance JSON retains reusable palette positions so the recipe can adapt to another palette.\n' : '') +
    (model.design.forms.some(form => form.setting === "alignment") ? '\n## Alignment\n\nApply `nuance-alignment` to a content stack inside a container or grid cell. Text and actions follow the horizontal choice; vertical positioning uses any available height. Set the stack height in your layout when you need visible top/middle/bottom positioning. Container frame placement stays independent.\n' : '') +
    (model.hasButtons ? '\n## Buttons\n\nUse `nuance-button` with a variant (`nuance-button--primary`, `--secondary`, `--outline`, `--ghost`, `--link`) and a size (`nuance-button--small`, `--medium`, `--large`). Medium is the default.\n\n```html\n<button type="button" class="nuance-button nuance-button--primary nuance-button--medium"><span class="nuance-button__content">Continue</span></button>\n```\n\nUse native `disabled`, or `aria-disabled="true"` with your own activation guard. Wrap content in `nuance-button__content` to preserve its width and accessible name during loading. Loading uses `aria-busy="true"`; disable activation and supply an accessible label (e.g. `aria-label="Saving"`). Icon-only buttons use `nuance-button--icon` and require an accessible name.\n'
      : '\nNo Buttons family was selected. This export contains system tokens; select a Buttons family in Design to export button classes.\n') +
    '\n## Fonts\n\nFont binaries are not bundled. `fonts.css` references the selected versioned WOFF2 assets on the upstream CDN. Download and self-host those files if required, update the URLs and retain their license notices.\n\n' +
    model.fonts.map(font => `- ${font.family}, weight ${font.weight}: ${font.url}\n  License: ${font.license.spdx} — ${font.license.url}\n  Notice: ${font.license.noticeUrl}`).join("\n") +
    '\n\n## Source and compatibility\n\nSemantic mappings belong to Design; reusable geometry belongs to Form. Preview selection, forced preview states and inspect mode are not exported. The package exports a system, not landing-page or dashboard HTML. No account credentials or profile data are included.\n\nDTCG format: https://www.designtokens.org/tr/2025.10/format/\nTailwind themes: https://tailwindcss.com/docs/theme\n';
}

export function createExportFiles(model: DesignExportModel, format: DesignExportFormat): ExportFile[] {
  if (format === "project") return [{ name: "design.nuance.json", content: JSON.stringify(model.design, null, 2) + "\n" }];
  if (format === "tokens") return [{ name: "design.tokens.json", content: exportTokensJson(model) }];
  return [
    { name: format === "css" ? "system.css" : "tailwind.css", content: format === "css" ? `${header(model)}@import "./tokens.css";\n${model.hasButtons ? '@import "./buttons.css";\n' : ''}` : exportTailwindCss(model) },
    { name: "tokens.css", content: exportTokensCss(model) }, { name: "fonts.css", content: exportFontsCss(model) },
    ...(model.hasButtons ? [{ name: "buttons.css", content: exportButtonsCss(model) }] : []),
    { name: "README.md", content: exportReadme(model, format) },
  ];
}
