import { createAlignmentStudy } from "../src/nuance/domain/formStudies";
import { createAlignmentConfiguration, readAlignmentConfiguration, resolveAlignment, HORIZONTAL_ALIGNMENTS, VERTICAL_ALIGNMENTS } from "../src/nuance/domain/alignment";
import { createGradientsStudy } from "../src/nuance/domain/formStudies";
import { createGradientsConfiguration, readGradientsConfiguration, resolveGradient, gradientSurface, gradientSamples } from "../src/nuance/domain/gradients";
import { mix } from "../src/nuance/domain/designPreview";
import { createGridsStudy, createContainersStudy } from "../src/nuance/domain/formStudies";
import { createGridsConfiguration, createContainersConfiguration, readGridsConfiguration, readContainersConfiguration } from "../src/nuance/domain/layoutSchemes";
import { createDensityStudy } from "../src/nuance/domain/formStudies";
import { readDensityConfiguration } from "../src/nuance/domain/density";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSizingConfiguration, moveSizingPoint, sizingConstraint, sizingCurve, sizingTokens, type ThreePoints, type SizingPrecision } from "../src/nuance/domain/sizing";
import { createSizingStudy, deserializeFormStudy, readFormStudy, serializeFormStudy } from "../src/nuance/domain/formStudies";
import { readSavedFormStudy } from "../src/nuance/account/formStudyRepository";
import { createSurfacesStudy, formSizingIssues } from "../src/nuance/domain/formStudies";
import { createSurfacesConfiguration, readSurfacesConfiguration, resolveSurfaces, SURFACE_VARIANTS } from "../src/nuance/domain/surfaces";
import { previewColors, previewContrast } from "../src/nuance/domain/designPreview";
import { resolveDesignSystem, scopeDesignSurface } from "../src/nuance/domain/designSystem";

const id = "33333333-3333-4333-8333-333333333333";
const curves: ThreePoints[] = [[0, 0, 0], [1, 1, 1], [0, 0.5, 1], [0.01, 0.99, 0.99], [0.0625, 0.25, 0.5625]];

test("surface families validate palette-relative treatments and round-trip without sizing dependencies", () => {
  const values = createSurfacesConfiguration();
  values.assignments.hero = "accent";
  const study = createSurfacesStudy(id, "Layered sections", values);
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
  assert.deepEqual(formSizingIssues([study]), []);
  values.assignments.hero = "inverse";
  assert.equal(study.values.assignments.hero, "accent");
  for (const raw of [null, {}, { ...values, extra: true }, { ...values, subtleStrength: 21 }, { ...values, raisedStrength: 1.5 },
    { ...values, borderStrength: 0 }, { ...values, assignments: { ...values.assignments, hero: "glass" } },
    { ...values, assignments: { ...values.assignments, unknown: "base" } }]) assert.throws(() => readSurfacesConfiguration(raw));
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "size-1", value: 1 }] }));
});

test("surface text and muted colors stay readable across light, dark and saturated palettes", () => {
  const defaults = previewColors();
  for (const colors of [defaults, { ...defaults, background: "#10151D", ink: "#F4F7FA", accent: "#7755CC", accentInk: "#FFFFFF" },
    { ...defaults, background: "#F35D2A", ink: "#111111", accent: "#FACA21", accentInk: "#FFFFFF" }]) {
    const before = JSON.stringify(colors);
    const surfaces = resolveSurfaces(colors);
    for (const variant of SURFACE_VARIANTS) {
      assert.ok(previewContrast(surfaces[variant].text, surfaces[variant].background) >= 4.5);
      assert.ok(previewContrast(surfaces[variant].muted, surfaces[variant].background) >= 4.5);
    }
    assert.equal(JSON.stringify(colors), before);
  }
  const system = resolveDesignSystem(), scoped = scopeDesignSurface(system, "inverse");
  assert.equal(scoped.variants.primary, system.variants.primary, "shared brand fills stay intact");
  assert.ok(previewContrast(scoped.variants.ghost.foreground, system.surfaces.inverse.background) >= 4.5);
  assert.notEqual(scoped.variants.ghost.foreground, system.variants.ghost.foreground);
});

test("snapping reserves distinct positive tokens, preserves zero and fixes the exact maximum", () => {
  for (const precision of [1, 2, 4] as SizingPrecision[]) {
    for (let steps = 6; steps <= 12; steps++) {
      for (const maxSize of [steps * precision, (steps + 1) * precision, 128, 4096]) {
        for (const points of curves) {
          const tokens = sizingTokens({ ...createSizingConfiguration(), maxSize, precision, steps, points });
          assert.equal(tokens.length, steps + 1);
          assert.deepEqual(tokens[0], { name: "size-0", value: 0 });
          assert.deepEqual(tokens.at(-1), { name: `size-${steps}`, value: maxSize });
          tokens.forEach((token, index) => {
            assert.equal(token.value % precision, 0);
            assert.ok(token.value <= maxSize);
            assert.equal(token.name, `size-${index}`);
            if (index) assert.ok(token.value > tokens[index - 1].value);
          });
        }
      }
    }
  }
});

test("uncontested values snap to nearest precision increments", () => {
  const configuration = { ...createSizingConfiguration(), points: [0.25, 0.5, 0.75] as ThreePoints, maxSize: 104 };
  assert.equal(sizingTokens({ ...configuration, precision: 1 })[1].value, 10);
  assert.equal(sizingTokens({ ...configuration, precision: 2 })[1].value, 10);
  assert.equal(sizingTokens({ ...configuration, precision: 4 })[1].value, 12);
  assert.ok(sizingConstraint(38, 4, 10));
  assert.ok(sizingConstraint(40, 4, 11));
  assert.ok(sizingConstraint(130, 4, 10));
  assert.ok(sizingConstraint(128, 2, 13));
  assert.ok(sizingConstraint(Number.NaN, 1, 10));
  assert.throws(() => sizingTokens({ ...configuration, precision: 4, maxSize: 130 }), /multiple/);
});

test("uneven horizontal knot positions preserve smooth ordered curves and control point interpolation", () => {
  for (const points of curves) {
    for (const positions of [[0.04, 0.08, 0.12], [0.04, 0.5, 0.96], [0.88, 0.92, 0.96]] as ThreePoints[]) {
      let previous = 0;
      for (let i = 0; i <= 1000; i++) {
        const next = sizingCurve(points, i / 1000, positions);
        assert.ok(Number.isFinite(next) && next >= previous - 1e-10 && next >= -1e-10 && next <= 1 + 1e-10);
        previous = next;
      }
      positions.forEach((x, index) => assert.ok(Math.abs(sizingCurve(points, x, positions) - points[index]) < 1e-10));
    }
  }
  const original = createSizingConfiguration();
  const moved = moveSizingPoint(original, 1, 2, -2);
  assert.equal(moved.points[1], original.points[2]);
  assert.ok(Math.abs(moved.positions[1] - (original.positions[0] + 0.04)) < 1e-10);
  assert.deepEqual(original.positions, [0.25, 0.5, 0.75]);
});

test("changing steps and precision only resamples the existing continuous curve", () => {
  const original = createSizingConfiguration();
  const before = JSON.stringify(original);
  for (const steps of [6, 9, 12]) {
    const configuration = { ...original, steps };
    assert.equal(sizingTokens(configuration).length, steps + 1);
    for (let i = 0; i <= 100; i++) {
      assert.equal(sizingCurve(configuration.points, i / 100, configuration.positions), sizingCurve(original.points, i / 100, original.positions));
    }
  }
  assert.equal(JSON.stringify(original), before);
});

test("versioned Form studies round-trip exact source parameters and resolved output", () => {
  const configuration = moveSizingPoint({ ...createSizingConfiguration(), precision: 4, steps: 12 }, 1, 0.43, 0.62);
  const study = createSizingStudy(id, "  Spacious  ", configuration);
  assert.equal(study.name, "Spacious");
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
  assert.deepEqual(study.resolvedTokens, sizingTokens(configuration));
  assert.deepEqual(readSavedFormStudy({ id, setting: "sizing", document: study, updated_at: "2026-11-23T12:00:00Z" }).document, study);
  configuration.points[0] = 0;
  assert.notEqual(study.values.points[0], configuration.points[0], "documents do not share mutable draft arrays");
  assert.throws(() => readFormStudy({ ...study, schemaVersion: 2 }), /format/);
  assert.throws(() => readFormStudy({ ...study, generatorVersion: "future" }), /newer/);
  assert.throws(() => readFormStudy({ ...study, name: " " }), /format/);
  assert.throws(() => readFormStudy({ ...study, values: { ...study.values, positions: [0.5, 0.4, 0.7] } }), /curve/);
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [] }), /token/);
  assert.throws(() => readSavedFormStudy({ id: crypto.randomUUID(), setting: "sizing", document: study, updated_at: "2026-11-23T12:00:00Z" }), /read/);
});


import { createSpacingStudy } from "../src/nuance/domain/formStudies";
import { createSpacingConfiguration, resolveSpacing } from "../src/nuance/domain/spacing";
import { previewSizing } from "../src/nuance/domain/designPreview";

test("spacing saves aliases independently of a sizing source and resolves exact values", () => {
  const mappings = createSpacingConfiguration();
  const spacing = createSpacingStudy(crypto.randomUUID(), "  Airy  ", mappings);
  assert.equal(spacing.name, "Airy");
  assert.deepEqual(spacing.resolvedTokens, [], "no copied pixel values or source ownership");
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(spacing)), spacing);
  assert.notEqual(spacing.values, mappings);
  const sizing = createSizingStudy(id, "Base", createSizingConfiguration());
  const scaled = createSizingStudy(id, "Large", { ...createSizingConfiguration(), maxSize: 4096 });
  for (const study of [sizing, scaled]) {
    const values = resolveSpacing(spacing.values, study.resolvedTokens).values!;
    assert.equal(values["gap-size-02"], study.resolvedTokens[3].value);
    const preview = previewSizing(study, spacing);
    assert.equal(preview.gap, study.resolvedTokens[3].value);
    assert.equal(preview.small, study.resolvedTokens[1].value);
    assert.equal(preview.layout, study.resolvedTokens[5].value);
    assert.equal(preview.padding, study.resolvedTokens[4].value);
    assert.equal(preview.section, study.resolvedTokens[6].value);
  }
  assert.notDeepEqual(previewSizing(sizing, spacing), previewSizing(scaled, spacing));
  for (const invalid of ["size-13", "size--1", "12px", "size-1.5", null]) {
    assert.throws(() => createSpacingStudy(id, "Invalid", { ...mappings, "gap-size-01": invalid as string }), /token/);
  }
  assert.throws(() => readFormStudy({ ...spacing, resolvedTokens: [{ name: "gap-size-01", value: 12 }] }), /copied/);
  const sparse = createSpacingStudy(id, "Wide", { ...mappings, "gap-size-01": "size-12" });
  const result = resolveSpacing(sparse.values, sizing.resolvedTokens);
  assert.deepEqual(result.missing, ["size-12"]);
  assert.equal(result.values, null, "missing steps are never silently substituted");
  const zero = createSpacingStudy(id, "Zero", { ...mappings, "gap-size-01": "size-0" });
  assert.equal(previewSizing(sizing, zero).small, 0);
});

import { createRadiiStudy, formSizingIssues } from "../src/nuance/domain/formStudies";
import { createRadiiConfiguration, resolveRadii } from "../src/nuance/domain/radii";
import { previewRadii } from "../src/nuance/domain/designPreview";

test("radii keeps independent aliases, supports square corners and resolves the chosen sizing scale", () => {
  const mappings = createRadiiConfiguration();
  const radii = createRadiiStudy(crypto.randomUUID(), "  Soft corners  ", mappings);
  assert.equal(radii.name, "Soft corners");
  assert.notEqual(radii.values, mappings);
  assert.deepEqual(radii.resolvedTokens, []);
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(radii)), radii);
  for (const maxSize of [72, 128, 4096]) {
    const sizing = createSizingStudy(id, "Base", { ...createSizingConfiguration(), maxSize });
    const corners = previewRadii(sizing, radii);
    assert.deepEqual(corners, { control: sizing.resolvedTokens[1].value, card: sizing.resolvedTokens[2].value, panel: sizing.resolvedTokens[3].value });
    assert.equal(formSizingIssues([sizing, radii]).length, 0);
  }
  const square = createRadiiStudy(id, "Square", { ...mappings, "radius-size-01": "size-0" });
  const sizing = createSizingStudy(id, "Base", createSizingConfiguration());
  assert.equal(previewRadii(sizing, square).control, 0);
  assert.equal(formSizingIssues([radii])[0].setting, "radii");
  const unavailable = createRadiiStudy(id, "Missing", { ...mappings, "radius-size-02": "size-12" });
  assert.deepEqual(resolveRadii(unavailable.values, sizing.resolvedTokens), { missing: ["size-12"], values: null });
  assert.match(formSizingIssues([sizing, unavailable])[0].message, /size-12/);
  for (const invalid of ["size-13", "size--1", "12px", "size-1.5", null]) {
    assert.throws(() => createRadiiStudy(id, "Invalid", { ...mappings, "radius-size-01": invalid as string }), /token/);
  }
  assert.throws(() => readFormStudy({ ...radii, resolvedTokens: [{ name: "radius-size-01", value: 4 }] }), /copied/);
  assert.throws(() => readFormStudy({ ...radii, generatorVersion: "future" }), /newer/);
});


test("pill radii persist as a fixed option and resolve to 999px on every sizing scale", () => {
  const pill = createRadiiStudy(crypto.randomUUID(), "Pill", { "radius-size-01": "pill", "radius-size-02": "pill", "radius-size-03": "pill" });
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(pill)), pill);
  for (const steps of [6, 8, 12]) {
    const sizing = createSizingStudy(id, "Base", { ...createSizingConfiguration(), steps });
    assert.deepEqual(previewRadii(sizing, pill), { control: 999, card: 999, panel: 999 });
    assert.deepEqual(formSizingIssues([sizing, pill]), []);
  }
  assert.equal(resolveRadii(pill.values, []).values!["radius-size-01"], 999, "Pill needs no sizing token");
  assert.throws(() => createSpacingStudy(id, "Invalid", { ...createSpacingConfiguration(), "gap-size-01": "pill" }), /token/);
  assert.throws(() => createRadiiStudy(id, "Invalid", { ...createRadiiConfiguration(), "radius-size-01": "999px" }), /token/);
});

import { createBordersStudy } from "../src/nuance/domain/formStudies";
import { createBordersConfiguration, resolveBorders } from "../src/nuance/domain/borders";
import { previewBorders, previewColors } from "../src/nuance/domain/designPreview";

test("borders preserve fixed widths, sizing references, line styles and palette roles", () => {
  const original = createBordersConfiguration();
  const borders = createBordersStudy(crypto.randomUUID(), "  Fine lines  ", original);
  assert.equal(borders.name, "Fine lines");
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(borders)), borders);
  assert.deepEqual(borders.resolvedTokens, []);
  assert.notEqual(borders.values.widths, original.widths);
  assert.deepEqual(formSizingIssues([borders]), [], "fixed border widths do not require a sizing study");
  assert.equal(resolveBorders(borders.values, []).values!["border-size-01"], 1);
  assert.equal(previewBorders(undefined, undefined, borders).control, 1);
  const linked = createBordersStudy(id, "Linked", { widths: { ...original.widths, "border-size-02": "size-8", "border-size-03": "none" }, style: "dashed", colorRole: "accent" });
  assert.match(formSizingIssues([linked])[0].message, /Size & Space system/);
  const short = createSizingStudy(id, "Short", { ...createSizingConfiguration(), steps: 6 });
  assert.match(formSizingIssues([short, linked])[0].message, /size-8/);
  for (const maxSize of [128, 4096]) {
    const sizing = createSizingStudy(id, "Base", { ...createSizingConfiguration(), maxSize });
    const preview = previewBorders(undefined, sizing, linked);
    assert.equal(preview.card, sizing.resolvedTokens[8].value);
    assert.equal(preview.panel, 0);
    assert.equal(preview.style, "dashed");
    assert.equal(preview.color, previewColors().accent);
    assert.deepEqual(formSizingIssues([sizing, linked]), []);
  }
  for (const patch of [{ style: "unknown" }, { colorRole: "red" }, { widths: { ...original.widths, "border-size-01": "999px" } }, { widths: {} }]) {
    assert.throws(() => createBordersStudy(id, "Invalid", { ...original, ...patch } as typeof original));
  }
  assert.throws(() => readFormStudy({ ...borders, generatorVersion: "future" }), /newer/);
  assert.throws(() => readFormStudy({ ...borders, resolvedTokens: [{ name: "border-size-01", value: 1 }] }), /copied/);
});


test("density schemes round-trip as presets without copying or requiring a sizing scale", () => {
  const values = { preset: "compact" as const };
  const study = createDensityStudy(id, "Tight layouts", values);
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
  assert.deepEqual(formSizingIssues([study]), []);
  assert.deepEqual(study.resolvedTokens, []);
  assert.deepEqual(readSavedFormStudy({ id, setting: "density", document: study, updated_at: "2026-12-15T12:00:00Z" }).document, study);
  for (const raw of [null, {}, { preset: "tiny" }, { preset: undefined }, []]) assert.throws(() => readDensityConfiguration(raw));
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "size-1", value: 4 }] }));
  assert.throws(() => readFormStudy({ ...study, generatorVersion: "future-version" }));
});


test("grid and container schemes validate responsive rules and persist references without copying scale values", () => {
  const grids = createGridsStudy(id, "Editorial", createGridsConfiguration());
  const containers = createContainersStudy("44444444-4444-4444-8444-444444444444", "Content frame", createContainersConfiguration());
  for (const study of [grids, containers]) {
    assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
    assert.deepEqual(study.resolvedTokens, []);
    assert.deepEqual(formSizingIssues([study]), [], "spacing aliases work with the initial design spacing");
    assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "size-1", value: 4 }] }));
    assert.throws(() => readFormStudy({ ...study, generatorVersion: "future-version" }));
  }
  for (const patch of [{ columns: 0 }, { columns: 5 }, { columns: 1.5 }, { columns: 1 }, { tabletColumns: 4 }, { mobileColumns: 3 }, { gutter: "2px" }, { gutter: "size-13" }])
    assert.throws(() => readGridsConfiguration({ ...grids.values, ...patch }));
  for (const patch of [{ mode: "fixed" }, { maxWidth: 0 }, { maxWidth: 1000 }, { alignment: "right" }, { padding: "20px" }, { padding: "size-13" }])
    assert.throws(() => readContainersConfiguration({ ...containers.values, ...patch }));
});

test("grid and container sizing references require the selected scale while spacing roles follow density", () => {
  const sizing = createSizingStudy(id, "Scale", createSizingConfiguration());
  const grids = createGridsStudy("44444444-4444-4444-8444-444444444444", "Gutters", { ...createGridsConfiguration(), gutter: "size-6" });
  const containers = createContainersStudy("55555555-5555-4555-8555-555555555555", "Frame", { ...createContainersConfiguration(), padding: "size-12" });
  assert.equal(formSizingIssues([grids]).length, 1);
  assert.equal(formSizingIssues([sizing, grids]).length, 0);
  assert.equal(formSizingIssues([sizing, grids, containers]).length, 1);
  const roleGrid = { values: createGridsConfiguration() }, roleContainer = { values: createContainersConfiguration() };
  const regular = resolveDesignSystem({ sizing, grids: roleGrid, containers: roleContainer });
  const spacious = resolveDesignSystem({ sizing, grids: roleGrid, containers: roleContainer, density: "spacious" });
  assert.ok(spacious.grid!.gap > regular.grid!.gap);
  assert.ok(spacious.container!.inset > regular.container!.inset);
  assert.equal(resolveDesignSystem({ sizing, grids, density: "spacious" }).grid!.gap, sizing.resolvedTokens.find(token => token.name === "size-6")!.value);
});


test("gradient recipes snapshot palette positions, validate stop order and round-trip without palette ownership", () => {
  const values = createGradientsConfiguration();
  const study = createGradientsStudy(id, "Dawn", values);
  assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
  assert.deepEqual(formSizingIssues([study]), []);
  assert.deepEqual(study.resolvedTokens, []);
  values.stops[0].color = 4; values.assignments.hero = false;
  assert.equal(study.values.stops[0].color, 1);
  assert.equal(study.values.assignments.hero, true);
  assert.ok(!JSON.stringify(study).includes("#"));
  for (const patch of [{ type: "conic" }, { angle: 361 }, { angle: NaN }, { x: -1 }, { y: 101 }, { extra: true },
    { stops: [values.stops[0]] }, { stops: [...values.stops, ...values.stops, ...values.stops] },
    { stops: [{ color: 7, position: 0, opacity: 100 }, values.stops[1]] },
    { stops: [{ color: 1, position: 80, opacity: 100 }, { color: 2, position: 40, opacity: 100 }] },
    { stops: [{ color: 1, position: 0, opacity: 101 }, values.stops[1]] }, { assignments: {} }]) assert.throws(() => readGradientsConfiguration({ ...study.values, ...patch }));
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "color-1", value: 1 }] }));
  assert.throws(() => readFormStudy({ ...study, generatorVersion: "future-version" }));
});

test("gradient stops follow palette positions across palettes, repeat safely, and support radial geometry and transparency", () => {
  const values = createGradientsConfiguration(); values.stops[1].color = 5; values.stops[1].opacity = 50;
  const a = resolveGradient(values, ["#FFFFFF", "#FF0000", "#000000"]);
  const b = resolveGradient(values, ["#0000FF", "#00FF00", "#FFFF00"]);
  assert.equal(a.stops[1].paletteIndex, 1);
  assert.equal(a.stops[1].hex, "#FF0000");
  assert.notEqual(a.css, b.css);
  assert.match(a.css, /linear-gradient\(135deg/);
  assert.match(a.css, /#FF000080 100%/);
  assert.match(resolveGradient({ ...values, type: "radial", x: 25, y: 70 }, []).css, /radial-gradient\(ellipse at 25% 70%/);
});

test("gradient section text and transparent actions stay readable across the full ramp and underlying surfaces", () => {
  for (const palette of [["#000000", "#FFFFFF"], ["#FF0000", "#00FF00", "#0000FF"], ["#FFF1CC", "#FCECB8"], ["#000011", "#102030"]]) {
    for (const opacity of [0, 40, 100]) {
      const recipe = createGradientsConfiguration(); recipe.stops[0].opacity = opacity;
      const gradient = resolveGradient(recipe, palette), system = resolveDesignSystem({ gradients: { values: recipe } });
      for (const variant of SURFACE_VARIANTS) {
        const applied = gradientSurface(gradient, system.surfaces[variant]);
        for (const color of gradientSamples(gradient, system.surfaces[variant].background))
          assert.ok(previewContrast(applied.surface.text, mix(color, applied.overlay, applied.scrim)) >= 4.5);
        const scoped = scopeDesignSurface(system, variant, applied.surface);
        assert.equal(scoped.variants.ghost.foreground, applied.surface.text);
        assert.equal(scoped.interactions.focus, applied.surface.text);
      }
    }
  }
});


test("alignment schemes preserve all nine logical positions without sizing dependencies", () => {
  for (const horizontal of HORIZONTAL_ALIGNMENTS) for (const vertical of VERTICAL_ALIGNMENTS) {
    const values = { horizontal, vertical };
    const study = createAlignmentStudy(id, "Position", values);
    assert.deepEqual(deserializeFormStudy(serializeFormStudy(study)), study);
    assert.deepEqual(study.resolvedTokens, []);
    assert.deepEqual(formSizingIssues([study]), []);
    assert.deepEqual(resolveDesignSystem({ alignment: study }).alignment, resolveAlignment(values));
    const original = study.values.horizontal;
    values.horizontal = horizontal === "start" ? "end" : "start";
    assert.equal(study.values.horizontal, original, "saved schemes own their values");
  }
  const defaults = createAlignmentConfiguration();
  for (const invalid of [null, [], {}, { horizontal: "left", vertical: "top" }, { ...defaults, vertical: "stretch" }, { ...defaults, extra: true }])
    assert.throws(() => readAlignmentConfiguration(invalid));
  const study = createAlignmentStudy(id, "Position", defaults);
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "position", value: 1 }] }));
  assert.throws(() => readFormStudy({ ...study, generatorVersion: "future-version" }));
  assert.equal(resolveDesignSystem().alignment, undefined, "existing designs keep their template alignment");
});
