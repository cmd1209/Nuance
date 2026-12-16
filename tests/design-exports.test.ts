import { createAlignmentStudy } from "../src/nuance/domain/formStudies";
import { createGradientsStudy } from "../src/nuance/domain/formStudies";
import { createGradientsConfiguration } from "../src/nuance/domain/gradients";
import { createGridsStudy, createContainersStudy } from "../src/nuance/domain/formStudies";
import { createGridsConfiguration, createContainersConfiguration } from "../src/nuance/domain/layoutSchemes";
import { createDensityStudy } from "../src/nuance/domain/formStudies";
import { test } from "node:test";
import assert from "node:assert/strict";
import { editorComposition, historicalComposition, WADA_PALETTES } from "../src/nuance/domain/wada";
import { readDesign } from "../src/nuance/domain/designs";
import { selectTypeface } from "../src/nuance/domain/typefaces";
import { createSizingConfiguration } from "../src/nuance/domain/sizing";
import { createSpacingConfiguration } from "../src/nuance/domain/spacing";
import { createSizeSpaceStudy, createButtonsStudy, createRadiiStudy, createInteractionStudy, createSizingStudy, createSpacingStudy } from "../src/nuance/domain/formStudies";
import { createButtonsConfiguration, tokenButtonConfiguration } from "../src/nuance/domain/buttons";
import { createRadiiConfiguration } from "../src/nuance/domain/radii";
import { createInteractionConfiguration } from "../src/nuance/domain/interactions";
import { createNoBordersStudy } from "../src/nuance/domain/designDefaults";
import { COLOR_SPECTRUM_VERSION, colorSpectrum } from "../src/nuance/domain/colorSpectrum";
import { resolveDesignSystem } from "../src/nuance/domain/designSystem";
import { createDesignExportModel, validateExportModel } from "../src/nuance/export/designModel";
import { createExportFiles, exportTokensJson, exportTailwindCss, exportTokensCss, exportButtonsCss } from "../src/nuance/export/designFormats";
import { zipTextFiles } from "../src/nuance/export/zip";
import { prepareDesignDownload } from "../src/nuance/export/designDownload";
import { createSurfacesStudy } from "../src/nuance/domain/formStudies";
import { createSurfacesConfiguration, SURFACE_VARIANTS } from "../src/nuance/domain/surfaces";
import { scopeDesignSurface } from "../src/nuance/domain/designSystem";

function fixture() {
  const sizing = createSizeSpaceStudy(crypto.randomUUID(), "Rhythm", createSizingConfiguration(), createSpacingConfiguration());
  const config = tokenButtonConfiguration(createButtonsConfiguration(), sizing.resolvedTokens);
  config.sizes.medium.paddingX = "23px";
  const buttons = createButtonsStudy(crypto.randomUUID(), "Buttons", config);
  const color = editorComposition(historicalComposition(WADA_PALETTES[0]));
  return readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "My / Studio ✦", template: "landing", color,
    typeface: selectTypeface("google-fonts:inter"), headingTypeface: selectTypeface("google-fonts:arvo"),
    typography: { body: { weight: 500, sizeToken: "size-3", lineHeight: 1.6, letterSpacing: 0.02 }, headings: { weight: 700, sizeToken: "size-6" } },
    colorSettings: { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: { accent: { colorId: color.colors[0].id, step: "original" }, secondary: { colorId: color.colors[1].id, step: 200 }, onSecondary: { fixed: "#000000" } } },
    forms: [sizing, buttons, createNoBordersStudy(), createRadiiStudy(crypto.randomUUID(), "Pills", { ...createRadiiConfiguration(), "radius-size-01": "pill" }), createInteractionStudy(crypto.randomUUID(), "States", createInteractionConfiguration())] });
}

test("surfaces export exact paired colors, contextual buttons and saved section assignments", () => {
  const design = fixture();
  const values = createSurfacesConfiguration(); values.assignments.hero = "accent";
  const surfaces = createSurfacesStudy(crypto.randomUUID(), "Sections", values);
  design.forms.push(surfaces);
  const model = createDesignExportModel(design);
  const system = resolveDesignSystem({ composition: design.color, colorSettings: design.colorSettings, surfaces,
    buttons: design.forms.find(form => form.setting === "buttons"), interactions: design.forms.find(form => form.setting === "interaction-states") });
  const tokens = new Map(model.tokens.map(token => [token.path, token.value]));
  for (const variant of SURFACE_VARIANTS) {
    assert.equal(tokens.get(`surface.${variant}.background`), system.surfaces[variant].background);
    assert.equal(tokens.get(`surface.${variant}.text`), system.surfaces[variant].text);
    assert.equal(tokens.get(`surface.${variant}.button.ghost.hover`), scopeDesignSurface(system, variant).variants.ghost.hover);
  }
  const css = exportTokensCss(model);
  for (const variant of SURFACE_VARIANTS) assert.ok(css.includes(`.nuance-surface--${variant}`));
  assert.ok(css.includes("--surface-button-ghost-text"));
  assert.deepEqual(readDesign(JSON.parse(createExportFiles(model, "project")[0].content)).forms.find(form => form.setting === "surface-treatment")!.values, values);
});

test("guided families export only their chosen sizes and styles across CSS and token adapters", () => {
  const design = fixture();
  const buttons = design.forms.find(form => form.setting === "buttons")!;
  buttons.values.options = { sizes: ["medium"], variants: ["primary", "ghost"], icons: ["none", "trailing"] };
  const model = createDesignExportModel(design);
  const css = exportButtonsCss(model);
  assert.match(css, /\.nuance-button--medium/);
  assert.match(css, /\.nuance-button--ghost/);
  assert.doesNotMatch(css, /\.nuance-button--(?:small|large|outline|secondary)\s*\{/);
  assert.ok(model.tokens.some(token => token.path === "button.size.medium.height"));
  assert.ok(!model.tokens.some(token => /^button\.size\.(?:small|large)\./.test(token.path)));
  assert.ok(!model.tokens.some(token => /^button\.variant\.(?:secondary|outline|link)\./.test(token.path)));
  const tokenCss = exportTokensCss(model);
  for (const reference of css.matchAll(/var\((--nuance-[a-z0-9-]+)\)/g)) assert.ok(tokenCss.includes(`${reference[1]}:`), `no missing CSS reference ${reference[1]}`);
  assert.deepEqual(readDesign(JSON.parse(createExportFiles(model, "project")[0].content)).forms.find(form => form.setting === "buttons")!.values.options, buttons.values.options);
});

test("button state overrides export without a separate state ingredient and supersede legacy settings", () => {
  const design = fixture();
  const buttons = design.forms.find(form => form.setting === "buttons")!;
  buttons.values.states = { ...createInteractionConfiguration(), focusWidth: 5, focusOffset: 3, disabledOpacity: 25, hoverStrength: 16 };
  const model = createDesignExportModel(design);
  const values = new Map(model.tokens.map(token => [token.path, token.value]));
  assert.equal(values.get("state.focus-width"), 5);
  assert.equal(values.get("state.focus-offset"), 3);
  assert.equal(values.get("state.disabled-opacity"), 0.25);
  assert.equal(values.get("state.hover-strength"), 0.16);
  design.forms = design.forms.filter(form => form.setting !== "interaction-states");
  assert.deepEqual(createDesignExportModel(design).tokens, model.tokens);
  assert.deepEqual(readDesign(JSON.parse(createExportFiles(model, "project")[0].content)).forms.find(form => form.setting === "buttons")!.values.states, buttons.values.states);
});

test("all export adapters share exact resolved values and preserve semantic/token references", () => {
  const design = fixture(), before = JSON.stringify(design), model = createDesignExportModel(design);
  const sizing = design.forms.find(form => form.setting === "sizing")!;
  const system = resolveDesignSystem({ composition: design.color, colorSettings: design.colorSettings, sizing, buttons: design.forms.find(form => form.setting === "buttons"), radii: design.forms.find(form => form.setting === "radii"), borders: design.forms.find(form => form.setting === "borders"), interactions: design.forms.find(form => form.setting === "interaction-states") });
  const byPath = new Map(model.tokens.map(token => [token.path, token]));
  assert.equal(byPath.get("button.size.medium.padding-x")!.value, 23);
  assert.equal(byPath.get("button.size.medium.padding-x")!.alias, undefined);
  assert.equal(byPath.get("button.size.medium.gap")!.alias, "space.gap-size-01");
  assert.equal(byPath.get("space.gap-size-01")!.alias, "size.size-1");
  assert.equal(byPath.get("button.variant.primary.fill")!.alias, "color.accent");
  assert.equal(byPath.get("color.accent")!.alias, "palette.color-1.original");
  assert.equal(byPath.get("radius.control")!.value, 999);
  assert.equal(byPath.get("button.variant.outline.border-width")!.value, 0);
  assert.equal(byPath.get("type.body.size")!.alias, "size.size-3");
  for (const [variant, values] of Object.entries(system.variants)) {
    assert.equal(byPath.get(`button.variant.${variant}.hover`)!.value, values.hover);
    assert.equal(byPath.get(`button.variant.${variant}.pressed`)!.value, values.active);
  }
  assert.equal(JSON.stringify(design), before);
  assert.deepEqual(readDesign(JSON.parse(createExportFiles(model, "project")[0].content)), design);
  assert.equal(model.fonts.length, 2);
  assert.ok(model.fonts.every(font => font.url.startsWith("https://") && !font.url.includes("/fonts/google/")));
  const css = exportTokensCss(model);
  assert.match(css, /--nuance-button-size-medium-gap: var\(--nuance-space-gap-size-01\)/);
  assert.match(css, /--nuance-type-body-tracking: 0.02em/);
  assert.match(exportTailwindCss(model), /@theme inline/);
  assert.match(exportTailwindCss(model), /--spacing-nuance-size-1: var\(--nuance-size-size-1\)/);
  assert.match(exportButtonsCss(model), /nuance-button--small/);
  assert.match(exportButtonsCss(model), /aria-busy="true"/);
});

test("DTCG output uses typed values, exact source tones and valid alias paths", () => {
  const model = createDesignExportModel(fixture()), json = JSON.parse(exportTokensJson(model));
  const read = (path: string) => path.split(".").reduce((value, part) => value[part], json);
  for (const token of model.tokens) {
    const output = read(token.path);
    assert.equal(output.$type, token.type);
    if (token.alias) assert.equal(output.$value, `{${token.alias}}`);
    else if (token.type === "dimension") assert.deepEqual(output.$value, { value: token.value, unit: "px" });
    else if (token.type === "color") {
      assert.equal(output.$value.colorSpace, "srgb");
      assert.equal(output.$value.components.length, 3);
      assert.ok(output.$value.components.every((value: number) => value >= 0 && value <= 1));
    }
  }
  assert.equal(read("color.transparent").$value.alpha, 0);
  const anchor = colorSpectrum(model.design.color.colors[0].hex).originalStep;
  assert.equal(read(`palette.color-1.${anchor}`).$value, "{palette.color-1.original}");
  assert.equal(read("type.body.tracking").$type, "number", "em tracking is a multiplier, not an invalid DTCG dimension unit");
  const invalid = structuredClone(model);
  invalid.tokens[0].alias = invalid.tokens[0].path;
  assert.throws(() => validateExportModel(invalid));
});

test("legacy designs and unset components export without inventing typography or button families", () => {
  const design = fixture(), sizing = createSizingStudy(crypto.randomUUID(), "Old scale", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Old gaps", { ...createSpacingConfiguration(), "padding-card": "size-6" });
  const legacy = readDesign({ ...design, typography: undefined, forms: [sizing, spacing] });
  const model = createDesignExportModel(legacy);
  assert.equal(model.tokens.find(token => token.path === "space.padding-card")!.value, sizing.resolvedTokens[6].value);
  assert.equal(model.tokens.some(token => token.path === "type.body.size"), false);
  assert.equal(model.tokens.some(token => token.path.startsWith("button.")), false);
  assert.equal(createExportFiles(model, "css").some(file => file.name === "buttons.css"), false);
  assert.ok(createExportFiles(model, "css").find(file => file.name === "README.md")!.content.includes("No Buttons family"));
  assert.throws(() => createDesignExportModel({ ...design, forms: [] }));
});

test("download names are safe, JSON stays portable and ZIP packages are deterministic UTF-8 archives", async () => {
  const design = fixture(), model = createDesignExportModel(design);
  const project = prepareDesignDownload(design, "project");
  assert.equal(project.name, "nuance-my-studio.nuance.json");
  assert.deepEqual(readDesign(JSON.parse(await project.blob.text())), design);
  const files = createExportFiles(model, "tailwind"), zipped = zipTextFiles(files);
  assert.deepEqual(zipped, zipTextFiles(files));
  const view = new DataView(zipped.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(zipped.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zipped.length - 14, true), files.length);
  assert.throws(() => zipTextFiles([{ name: "../unsafe.css", content: "" }]));
  assert.throws(() => prepareDesignDownload(design, "unknown" as never));
  const escaped = exportTokensCss(createDesignExportModel({ ...design, name: "*/ body { color: red } /*" }));
  assert.ok(escaped.startsWith("/* * / body"), "names cannot break out of a generated CSS comment");
});


test("density persists, preserves legacy spacing and rejects unsupported settings", () => {
  const design = fixture();
  assert.equal(readDesign(design).density, undefined);
  for (const density of ["compact", "comfortable", "spacious"] as const) {
    const saved = readDesign({ ...design, density });
    assert.equal(readDesign(JSON.parse(JSON.stringify(saved))).density, density);
  }
  for (const density of ["tiny", null, 2, {}]) assert.throws(() => readDesign({ ...design, density }), /density/);
});

test("density shifts layout aliases on the chosen scale while preserving buttons and source studies", () => {
  const design = fixture(), before = JSON.stringify(design.forms);
  const sizing = design.forms.find(form => form.setting === "sizing")!;
  const buttons = design.forms.find(form => form.setting === "buttons")!;
  const normal = resolveDesignSystem({ sizing, buttons });
  for (const density of ["compact", "comfortable", "spacious"] as const) {
    const system = resolveDesignSystem({ sizing, buttons, density });
    assert.deepEqual(system.buttonSizes, normal.buttonSizes);
    assert.equal(system.spacing.control, normal.spacing.control);
    for (const key of ["gap", "layout", "padding", "section"] as const) {
      assert.ok(sizing.resolvedTokens.some(token => token.value === system.spacing[key]));
      assert.equal(Math.sign(system.spacing[key] - normal.spacing[key]), density === "compact" ? -1 : density === "spacious" ? 1 : 0);
    }
    assert.ok(system.spacing.small > 0, "compact keeps nonzero small gaps");
    const model = createDesignExportModel({ ...design, density });
    validateExportModel(model);
    assert.equal(model.tokens.find(token => token.path === "space.padding-card")!.value, system.spacing.padding);
    assert.ok(exportTokensCss(model).includes("--nuance-space-padding-card: var(--nuance-size-size-"));
  }
  assert.equal(JSON.stringify(design.forms), before);
});

test("density exports keep button spacing aliases independent of layout density", () => {
  const design = fixture();
  const buttons = design.forms.find(form => form.setting === "buttons")!;
  buttons.values.sizes.medium.paddingX = "padding-card";
  const comfortable = createDesignExportModel(design);
  const spacious = createDesignExportModel({ ...design, density: "spacious" });
  const value = (model: typeof comfortable, path: string) => model.tokens.find(token => token.path === path)!;
  assert.equal(value(spacious, "button.size.medium.padding-x").value, value(comfortable, "button.size.medium.padding-x").value);
  assert.notEqual(value(spacious, "space.padding-card").value, value(comfortable, "space.padding-card").value);
  validateExportModel(spacious);
});


test("saved density ingredients drive the same saved design and export spacing", () => {
  const source = fixture();
  source.forms.push(createDensityStudy(crypto.randomUUID(), "Airy", { preset: "spacious" }));
  const saved = readDesign(source);
  assert.equal(saved.density, "spacious");
  assert.equal(readDesign(JSON.parse(JSON.stringify(saved))).density, "spacious");
  const model = createDesignExportModel(saved);
  assert.equal(model.design.forms.find(form => form.setting === "density")?.values.preset, "spacious");
  const sizing = saved.forms.find(form => form.setting === "sizing");
  assert.equal(model.tokens.find(token => token.path === "space.padding-card")!.value,
    resolveDesignSystem({ sizing, density: "spacious" }).spacing.padding);
  validateExportModel(model);
});


test("grids and containers export exact spacing aliases, responsive columns, portable CSS and saved snapshots", () => {
  const design = fixture();
  design.forms.push(createGridsStudy(crypto.randomUUID(), "Cards", { ...createGridsConfiguration(), columns: 4 }));
  design.forms.push(createContainersStudy(crypto.randomUUID(), "Frame", { ...createContainersConfiguration(), maxWidth: 640, padding: "size-4", alignment: "start" }));
  design.density = "spacious";
  const snapshot = readDesign(JSON.parse(JSON.stringify(design)));
  const model = createDesignExportModel(snapshot);
  validateExportModel(model);
  const token = (path: string) => model.tokens.find(item => item.path === path)!;
  assert.equal(token("grid.columns").value, 4);
  assert.equal(token("grid.gutter").alias, "space.gap-size-03");
  assert.equal(token("grid.tablet-columns").value, 2);
  assert.equal(token("grid.mobile-columns").value, 1);
  assert.equal(token("container.max-width").value, 640);
  assert.equal(token("container.padding").alias, "size.size-4");
  const css = exportTokensCss(model);
  for (const content of [".nuance-container", ".nuance-grid-frame", ".nuance-grid", "@container nuance-layout (max-width: 800px)", "@container nuance-layout (max-width: 480px)", "margin-inline: 0 auto"])
    assert.ok(css.includes(content));
  assert.deepEqual(readDesign(model.design), snapshot);
  const fluid = createDesignExportModel({ ...design, forms: design.forms.map(form => form.setting === "containers" ? { ...form, values: { ...form.values, mode: "fluid" } } : form) });
  assert.ok(exportTokensCss(fluid).includes("max-width: none"));
});


test("gradient exports retain palette references, geometry, opacity and readable section styles", () => {
  const design = fixture();
  const recipe = createGradientsConfiguration(); recipe.type = "radial"; recipe.x = 25; recipe.stops[1].opacity = 60;
  recipe.assignments.contact = true;
  design.forms.push(createGradientsStudy(crypto.randomUUID(), "Warm light", recipe));
  const model = createDesignExportModel(design);
  validateExportModel(model);
  const token = (path: string) => model.tokens.find(item => item.path === path)!;
  assert.equal(token("gradient.stop-1.color").alias, "palette.color-1.original");
  assert.equal(token("gradient.stop-2.opacity").value, 0.6);
  assert.equal(token("gradient.center-x").value, 0.25);
  const css = exportTokensCss(model);
  for (const text of ["--nuance-gradient-image", "radial-gradient", ".nuance-gradient--hero", ".nuance-gradient--contact", ".nuance-gradient--cards", "--button-hover-text"])
    assert.ok(css.includes(text));
  assert.ok(!css.includes(".nuance-gradient--footer"));
  assert.equal(token("gradient.hero.button.ghost.text").value, token("gradient.hero.text").value);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(model.design))), model.design);
  assert.equal(model.design.forms.find(form => form.setting === "gradients")?.values.stops[1].color, 2);
});


test("alignment exports preserve logical positions and compose independently of container placement", () => {
  const design = fixture();
  design.forms.push(createAlignmentStudy(crypto.randomUUID(), "Bottom end", { horizontal: "end", vertical: "end" }));
  design.forms.push(createContainersStudy(crypto.randomUUID(), "Frame", { ...createContainersConfiguration(), alignment: "center" }));
  const model = createDesignExportModel(design);
  validateExportModel(model);
  assert.equal(model.tokens.find(token => token.path === "alignment.horizontal-position")!.value, 1);
  assert.equal(model.tokens.find(token => token.path === "alignment.vertical-position")!.value, 1);
  const css = exportTokensCss(model);
  for (const value of [".nuance-alignment", "--nuance-alignment-text: end", "--nuance-alignment-items: flex-end", "--nuance-alignment-content: flex-end", "margin-inline: auto"])
    assert.ok(css.includes(value));
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(model.design))), model.design);
  assert.ok(!exportTokensCss(createDesignExportModel(fixture())).includes(".nuance-alignment"));
});
