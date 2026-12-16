import { typographySize, typographySizingIssue } from "../src/nuance/domain/designTypography";
import { emptySavedDesigns, emptyFormStudies, emptyTypefaceFavorites } from "./libraryFixtures";
import { applicationReducer, createApplicationState } from "../src/nuance/state/application";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cloneComposition, createComposition, normalizeHex, updateColor, type Composition } from "../src/nuance/domain/composition";
import { addColor, colorProportions, computeLayout, MIN_EXTENT, paintedRect, removeColor, resizeSplit } from "../src/nuance/domain/layout";
import { discoverPalettes, generatePalettes, initialPalettes, legacyInitialPalettes, nextColor, PRESET_HEXES, shuffledPalettes } from "../src/nuance/domain/palettes";
import { deserializeComposition, serializeComposition } from "../src/nuance/domain/serialization";
import { activeComposition, createEditorState, editorReducer, hasUnsavedChanges } from "../src/nuance/state/editor";
import { drawComposition } from "../src/nuance/export/png";
import { readSavedComposition } from "../src/nuance/account/repository";
import { authReturnUrl, readAuthReturn, validatePassword, MIN_PASSWORD_LENGTH } from "../src/nuance/account/emailAuth";
import { canSaveComposition, MAX_SAVED_COMPOSITIONS } from "../src/nuance/account/compositionLimit";
import { SOURCE_LIBRARY_LIMITS } from "../src/nuance/domain/categories";
import { createSizingConfiguration, moveSizingPoint, sizingCurve, sizingTokens } from "../src/nuance/domain/sizing";

test("sizing curves remain ordered and bounded through flat and steep segments", () => {
  for (const points of [[0, 0, 0], [1, 1, 1], [0, 0.5, 1], [0.01, 0.99, 0.99], [0.25, 0.5, 0.75]] as [number, number, number][]) {
    let previous = 0;
    for (let step = 0; step <= 1000; step++) {
      const value = sizingCurve(points, step / 1000);
      assert.ok(value >= previous - 1e-12 && value >= -1e-12 && value <= 1 + 1e-12);
      previous = value;
    }
    assert.equal(sizingCurve(points, 0), 0);
    assert.equal(sizingCurve(points, 1), 1);
  }
});

test("sizing point movement respects its neighbors and leaves the previous draft intact", () => {
  const original = createSizingConfiguration();
  const above = moveSizingPoint(original, 1, 2);
  const below = moveSizingPoint(original, 1, -1);
  assert.equal(above.points[1], original.points[2]);
  assert.equal(below.points[1], original.points[0]);
  assert.deepEqual(original.points, [0.0625, 0.25, 0.5625]);
});

test("sizing generates ten tokens plus zero and scales them with the maximum", () => {
  const configuration = { ...createSizingConfiguration(), maxSize: 100, points: [0.25, 0.5, 0.75] as [number, number, number] };
  const tokens = sizingTokens(configuration);
  assert.equal(tokens.length, 11);
  assert.deepEqual(tokens[0], { name: "size-0", value: 0 });
  assert.deepEqual(tokens[10], { name: "size-10", value: 100 });
  assert.deepEqual(tokens.map(token => token.value), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.deepEqual(sizingTokens({ ...configuration, maxSize: 200 }).map(token => token.value), tokens.map(token => token.value * 2));
});

const fixture = () => createComposition(PRESET_HEXES[0], "Test composition");

test("eight saved compositions blocks new documents while allowing edits and a replacement after deletion", () => {
  assert.equal(MAX_SAVED_COMPOSITIONS, 8);
  assert.deepEqual(SOURCE_LIBRARY_LIMITS, { colors:8, types:8, form:2 });
  const saved = Array.from({ length: MAX_SAVED_COMPOSITIONS }, (_, index) => ({ id: `saved-${index}` }));
  assert.equal(canSaveComposition(saved, "new"), false);
  assert.equal(canSaveComposition(saved, "saved-0"), true);
  assert.equal(canSaveComposition(saved.slice(1), "new"), true);
});

test("password creation enforces minimum length and matching confirmation without trimming passwords", () => {
  const password = "a".repeat(MIN_PASSWORD_LENGTH);
  assert.doesNotThrow(() => validatePassword(password, password));
  assert.throws(() => validatePassword(password.slice(1), password.slice(1)), /at least/);
  assert.throws(() => validatePassword(password, password + "x"), /do not match/);
  assert.throws(() => validatePassword(` ${password}`, password), /do not match/);
  assert.doesNotThrow(() => validatePassword(` ${password} `, ` ${password} `));
});

test("auth return URLs keep the app origin and path without propagating tokens or unrelated redirects", () => {
  assert.equal(authReturnUrl("recovery", "https://nuance.example/app/?next=https://other.example#access_token=private"), "https://nuance.example/app/?account=recovery");
  assert.equal(authReturnUrl("confirm", "http://localhost:5173/"), "http://localhost:5173/?account=confirm");
});

test("auth callback parsing distinguishes recovery, confirmation, and expired links", () => {
  assert.deepEqual(readAuthReturn("https://nuance.example/?account=recovery#access_token=test&type=recovery"), { kind: "recovery", hasError: false });
  assert.deepEqual(readAuthReturn("https://nuance.example/#type=recovery"), { kind: "recovery", hasError: false });
  assert.deepEqual(readAuthReturn("https://nuance.example/?account=recovery#error=access_denied&error_code=otp_expired"), { kind: "recovery", hasError: true });
  assert.deepEqual(readAuthReturn("https://nuance.example/?account=confirm"), { kind: "confirm", hasError: false });
  assert.deepEqual(readAuthReturn("https://nuance.example/"), { kind: null, hasError: false });
});

test("saved compositions validate cloud documents and reopen without cloning or losing edits", () => {
  const start = fixture();
  const original = updateColor(start, start.colors[0].id, "#654321");
  const saved = readSavedComposition({ id: original.id, document: original, updated_at: new Date().toISOString() });
  let state = editorReducer(createEditorState(), { type: "open-saved", composition: saved.composition });
  assert.deepEqual(activeComposition(state), original);
  const colorId = original.colors[0].id;
  state = editorReducer(state, { type: "color", colorId, hex: "#123456" });
  assert.equal(activeComposition(state)!.id, original.id);
  assert.equal(activeComposition(state)!.colors[0].hex, "#123456");
  state = editorReducer(state, { type: "clear-account" });
  assert.equal(state.view, "palettes");
  assert.deepEqual(state.drafts, {});
  assert.equal(activeComposition(state), undefined);
  assert.throws(() => readSavedComposition({ id: "wrong", document: original, updated_at: new Date().toISOString() }));
  assert.throws(() => readSavedComposition({ id: original.id, document: { ...original, layout: null }, updated_at: new Date().toISOString() }));
});

test("palette browser starts with a balanced batch and keeps its order while editing", () => {
  let state = createEditorState();
  const order = state.suggestions;
  assert.equal(state.suggestions.length, 60);
  assert.equal(state.suggestions.filter(palette => palette.source === "sanzo-wada").length, 30);
  assert.equal(state.suggestions.filter(palette => palette.source === "werner-nuance").length, 30);
  assert.equal(new Set(state.suggestions.map(palette => palette.id)).size, 60);
  const palette = state.suggestions[59];
  state = editorReducer(state, { type: "select-palette", palette });
  const draftId = activeComposition(state)!.id;
  state = editorReducer(state, { type: "back" });
  assert.equal(state.suggestions.length, 60);
  assert.equal(state.activeCompositionId, palette.id);
  state = editorReducer(state, { type: "select-palette", palette });
  assert.equal(activeComposition(state)!.id, draftId);
  const application = applicationReducer(createApplicationState(), { type: "theme" });
  assert.equal(state.suggestions, order);
});

test("palette shuffling changes order without duplicating or altering historical palettes", () => {
  const first = shuffledPalettes(() => 0);
  const second = shuffledPalettes(() => 0.5);
  assert.notDeepEqual(first.map(palette => palette.id), second.map(palette => palette.id));
  assert.notDeepEqual(first.map(palette => palette.id), WADA_PALETTES.map(reference => reference.paletteId));
  for (const palettes of [first, second]) {
    assert.equal(new Set(palettes.map(palette => palette.id)).size, 60);
    for (const palette of palettes.filter(palette => palette.source === "sanzo-wada")) {
      const reference = WADA_PALETTES.find(reference => reference.paletteId === palette.id)!;
      assert.equal(palette.historical, reference);
      assert.deepEqual(palette.colors.map(color => color.hex), reference.colors.map(color => normalizeHex(color.hex)));
    }
  }
});

function valid(composition: ReturnType<typeof fixture>) {
  assert.deepEqual(deserializeComposition(serializeComposition(composition)), composition);
  const { regions } = computeLayout(composition.layout);
  assert.equal(regions.length, composition.colors.length);
  assert.ok(Math.abs(regions.reduce((s, r) => s + r.width * r.height, 0) - 1) < 1e-10);
  for (const a of regions) {
    assert.ok(a.width >= MIN_EXTENT - 1e-10 && a.height >= MIN_EXTENT - 1e-10);
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= 1 + 1e-10 && a.y + a.height <= 1 + 1e-10);
    for (const b of regions) if (a !== b) assert.ok(Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) < 1e-10 || Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) < 1e-10);
    const rect = paintedRect(a, composition.artwork); assert.ok(rect.width > 0 && rect.height > 0);
  }
}
test("initial presets preserve the exact Figma HEX values and 50/25/25 split", () => {
  assert.deepEqual(legacyInitialPalettes().map(p => p.colors.map(c => c.hex)), PRESET_HEXES);
  assert.deepEqual(computeLayout(fixture().layout).regions.map(r => r.width * r.height), [0.5, 0.25, 0.25]);
});
test("color proportions follow resized geometry and survive saving without depending on gutters", () => {
  const initial = fixture();
  const edited = resizeSplit(initial, initial.layout.id, 0.6);
  const shares = colorProportions(edited);
  assert.deepEqual(shares.map(item => item.colorId), edited.colors.map(color => color.id));
  shares.forEach((item, index) => assert.ok(Math.abs(item.proportion - [0.6, 0.2, 0.2][index]) < 1e-10));
  assert.deepEqual(colorProportions(deserializeComposition(serializeComposition(edited))), shares);
  assert.deepEqual(colorProportions({ ...edited, artwork: { width: 1000, height: 800, gap: 20 } }), shares);
  const extended = addColor(edited, "#123456");
  assert.ok(Math.abs(colorProportions(extended).reduce((total, item) => total + item.proportion, 0) - 1) < 1e-10);
});
test("HEX validation accepts shorthand and rejects malformed or alpha colors", () => {
  assert.equal(normalizeHex(" abc "), "#AABBCC"); assert.equal(normalizeHex("#12abEF"), "#12ABEF");
  for (const value of ["", "#12345", "#abcdef00", "xyz", "red"]) assert.equal(normalizeHex(value), null);
});
test("adding colors yields 50/25/12.5/12.5, preserves IDs, and stops at six", () => {
  const start = fixture(); let c = addColor(start, "#123456");
  assert.deepEqual(computeLayout(c.layout).regions.map(r => r.width * r.height), [0.5, 0.25, 0.125, 0.125]);
  assert.deepEqual(c.colors.slice(0, 3).map(c => c.id), start.colors.map(c => c.id));
  c = addColor(addColor(c, "#567890"), "#ABCDEF"); valid(c);
  assert.equal(c.colors.length, 6); assert.equal(addColor(c, "#777777"), c);
});
test("every leaf can be removed without gaps, overlaps, or stale colors", () => {
  let c = fixture(); for (let i = 0; i < 3; i++) c = addColor(c, nextColor(c));
  for (const color of c.colors) { const next = removeColor(c, color.id); valid(next); assert.equal(next.colors.length, 5); assert.ok(!next.colors.some(v => v.id === color.id)); }
  assert.equal(removeColor(fixture(), "missing" ).colors.length, 3);
});
test("all dividers clamp extreme drags and preserve partition geometry after additions and removals", () => {
  let c = fixture();
  for (let i = 0; i < 3; i++) c = addColor(c, nextColor(c));
  for (let round = 0; round < 100; round++) {
    for (const divider of computeLayout(c.layout).dividers) { c = resizeSplit(c, divider.id, round % 2 ? -10 : 10); valid(c); }
  }
  for (let i = 0; i < 3; i++) { c = removeColor(c, c.colors[i % c.colors.length].id); valid(c); }
  assert.equal(resizeSplit(c, c.layout.id, NaN), c);
});
test("generated suggestions replace rather than append, remain distinct, and avoid the previous set", () => {
  let previous = initialPalettes();
  for (let n = 0; n < 100; n++) {
    const next = generatePalettes(previous); assert.equal(next.length, 3);
    assert.equal(new Set(next.map(p => p.colors.map(c => c.hex).join())).size, 3);
    for (const p of next) { valid(p); assert.ok(previous.every(old => old.colors.map(c => c.hex).join() !== p.colors.map(c => c.hex).join())); }
    previous = next;
  }
});
test("editor navigation retains drafts, protects original palettes, and keeps theme independent", () => {
  let state = createEditorState(); const original = JSON.stringify(state.suggestions[0]); const palette = state.suggestions[0];
  state = editorReducer(state, { type: "select-palette", palette }); const draftId = activeComposition(state)!.id;
  const colorId = activeComposition(state)!.colors[0].id;
  state = editorReducer(state, { type: "color", colorId, hex: "#0000FF" });
  const edited = serializeComposition(activeComposition(state)!);
  const application = applicationReducer(createApplicationState(), { type: "theme" }); assert.equal(serializeComposition(activeComposition(state)!), edited);
  state = editorReducer(state, { type: "back" }); state = editorReducer(state, { type: "select-palette", palette });
  assert.equal(activeComposition(state)!.id, draftId); assert.equal(activeComposition(state)!.colors[0].hex, "#0000FF");
  assert.equal(JSON.stringify(state.suggestions[0]), original); assert.equal(application.theme, "light");
  state = editorReducer(state, { type: "explore", suggestions: generatePalettes(state.suggestions) });
  assert.equal(state.suggestions.length, 3); assert.ok(Object.values(state.drafts).some(c => c.id === draftId));
});
test("documents round-trip with all IDs, geometry and exact colors intact", () => {
  let c = addColor(fixture(), "#112233"); c = resizeSplit(c, c.layout.id, 0.63); c = updateColor(c, c.colors[0].id, "#DEF");
  assert.deepEqual(deserializeComposition(serializeComposition(c)), c);
  const bad = JSON.parse(serializeComposition(c)); bad.schemaVersion = 2; assert.throws(() => deserializeComposition(JSON.stringify(bad)));
  bad.schemaVersion = 1; bad.layout.ratio = 0; assert.throws(() => deserializeComposition(JSON.stringify(bad)));
  bad.layout.ratio = 0.5; bad.colors[1].id = bad.colors[0].id; assert.throws(() => deserializeComposition(JSON.stringify(bad)));
});
test("PNG artwork uses the shared geometry and contains only palette fills", () => {
  const c = fixture(); const calls: { color: string; rect: number[] }[] = [];
  const context = { fillStyle: "", clearRect() {}, fillRect(...rect: number[]) { calls.push({ color: this.fillStyle, rect }); } };
  drawComposition(context as unknown as CanvasRenderingContext2D, c);
  assert.deepEqual(calls, [
    { color: "#196AAC", rect: [0, 0, 246, 300] },
    { color: "#CDC5B4", rect: [254, 0, 246, 146] },
    { color: "#B59DA4", rect: [254, 154, 246, 146] },
  ]);
});

import { WADA_COLORS, WADA_PALETTES, discoverWada, historicalComposition, editorComposition, resetHistoricalComposition } from "../src/nuance/domain/wada";
import { isAdaptation, paletteAttribution } from "../src/nuance/domain/composition";
import { hexToOklab, oklchToHex, perceptualDistance, suggestExtension } from "../src/nuance/domain/extension";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

test("vendored source preserves its pinned bytes, 159 colors, and all 348 ordered historical combinations", () => {
  const raw = readFileSync('src/nuance/data/sanzo-wada/v1/colors.json');
  assert.equal(createHash('sha256').update(raw).digest('hex'), '555f11c32eb8133078fd470dd7d5320533aaa8b636f12fa06a8dd3d0ee2703b4');
  assert.equal(WADA_COLORS.length,159); assert.equal(WADA_PALETTES.length,348);
  assert.deepEqual(WADA_PALETTES.map(p=>p.combinationNumber),Array.from({length:348},(_,i)=>i+1));
  for (const p of WADA_PALETTES) {
    assert.equal(p.paletteId,`sanzo-wada-${p.combinationNumber}`);
    const expected = WADA_COLORS.filter(c=>c.combinations.includes(p.combinationNumber));
    assert.deepEqual(p.colors.map(c=>[c.name,c.hex]),expected.map(c=>[c.name,c.hex]));
    assert.ok(p.originalColorCount>=2 && p.originalColorCount<=4);
    const c=historicalComposition(p); valid(c);
    assert.equal(c.currentColorCount,p.originalColorCount);
    assert.ok(c.colors.every(color=>color.origin==='original'));
    assert.ok(!isAdaptation(c));
  }
  assert.ok(Object.isFrozen(WADA_COLORS[0].rgb));
  assert.ok(Object.isFrozen(WADA_PALETTES[0].colors[0]));
  assert.throws(()=>{ (WADA_PALETTES[0].colors[0] as {hex:string}).hex='#000000'; });
});
test("Wada discovery shows three distinct historical palettes and excludes the entire previous set", () => {
  let previous = initialPalettes();
  for(let i=0;i<200;i++) {
    const next=discoverPalettes(previous,()=>i%2 ? 0 : 0.999999);
    assert.equal(new Set(next.map(p=>p.id)).size,3);
    for(const p of next) {
      assert.equal(p.source,'sanzo-wada'); assert.ok(!previous.some(old=>old.id===p.id));
      assert.equal(p.colors.length,p.historical!.originalColorCount);
      assert.ok(p.colors.every(c=>c.origin==='original'));
    }
    previous=next;
  }
  assert.ok(discoverPalettes([],()=>0.5,'procedural').every(p=>!p.historical));
});
test("all historical combinations extend deterministically to six distinct sRGB colors without mutating history", () => {
  const snapshot=JSON.stringify(WADA_PALETTES);
  const strategies=new Set<string>();
  for(const reference of WADA_PALETTES) {
    const historical=historicalComposition(reference);
    let c=editorComposition(historical);
    assert.ok(c.colors.length>=3); valid(c);
    if(reference.originalColorCount===2) {
      assert.equal(c.colors[2].origin,'generated');
      assert.equal(c.colors[2].name,'Nuance-generated extension');
      assert.ok(paletteAttribution(c).startsWith('Based on Sanzo Wada'));
      assert.deepEqual(computeLayout(c.layout).regions.map(r=>r.width*r.height),[0.5,0.25,0.25]);
      assert.ok(c.colors.slice(0,2).every(color=>perceptualDistance(hexToOklab(color.hex),hexToOklab(c.colors[2].hex))>=0.0649));
      assert.equal(c.colors[2].hex,editorComposition(historicalComposition(reference)).colors[2].hex);
    }
    while(c.colors.length<6) {
      const suggestion=suggestExtension(c); strategies.add(suggestion.strategy);
      assert.deepEqual(suggestion,suggestExtension(JSON.parse(JSON.stringify(c))));
      assert.match(suggestion.hex,/^#[0-9A-F]{6}$/);
      for(const color of c.colors) assert.ok(perceptualDistance(hexToOklab(suggestion.hex),hexToOklab(color.hex))>=0.0649,`${reference.paletteId}: ${suggestion.hex} vs ${color.hex}`);
      c=addColor(c,suggestion.hex); valid(c);
      assert.equal(c.colors.at(-1)!.origin,'generated');
      assert.equal(c.currentColorCount,c.colors.length);
    }
    assert.equal(addColor(c,'#ABCDEF'),c);
    assert.deepEqual(c.colors.slice(0,reference.originalColorCount).map(c=>c.hex),reference.colors.map(c=>c.hex.toUpperCase()));
    assert.equal(c.historical,reference);
    for(const color of c.colors) valid(removeColor(c,color.id));
    const originalSnapshot=JSON.stringify(reference);
    c=updateColor(c,c.colors[0].id,'#010203');
    assert.equal(c.colors[0].origin,'user');
    assert.equal(c.colors[0].originalHex,reference.colors[0].hex);
    assert.equal(JSON.stringify(reference),originalSnapshot);
    const reset=resetHistoricalComposition(c); valid(reset);
    assert.equal(reset.id,c.id); assert.equal(reset.createdAt,c.createdAt);
    assert.deepEqual(reset.colors.map(c=>c.hex),editorComposition(historical).colors.map(c=>c.hex));
    assert.equal(isAdaptation(reset),reference.originalColorCount===2);
  }
  assert.ok(strategies.size>=3,`Expected strategy variation, saw ${[...strategies]}`);
  assert.equal(JSON.stringify(WADA_PALETTES),snapshot);
});
test("extension uses current edited colors, respects muted palettes, and converts known OKLab values", () => {
  const red=hexToOklab('#FF0000');
  assert.ok(Math.abs(red.l-0.627955)<0.00001);
  assert.ok(Math.abs(red.a-0.224863)<0.00001);
  assert.ok(Math.abs(red.b-0.125846)<0.00001);
  assert.equal(oklchToHex(red.l,Math.hypot(red.a,red.b),Math.atan2(red.b,red.a)*180/Math.PI),'#FF0000');
  const c=fixture();
  const edited=c.colors.reduce((doc,color,i)=>updateColor(doc,color.id,['#685E58','#90988C','#D3C7B2'][i]),c);
  assert.notEqual(nextColor(c),nextColor(edited));
  const lab=hexToOklab(nextColor(edited)); assert.ok(Math.hypot(lab.a,lab.b)<0.08);
  for(const colors of [['#000000','#000000','#000000'],['#FFFFFF','#FFFFFF','#FFFFFF'],['#FF0000','#00FF00','#0000FF']]) {
    let c=createComposition(colors,'Edge case','edge');
    while(c.colors.length<6) {
      const hex=nextColor(c); assert.match(hex,/^#[0-9A-F]{6}$/);
      assert.ok(c.colors.every(color=>perceptualDistance(hexToOklab(hex),hexToOklab(color.hex))>=0.0649));
      c=addColor(c,hex);
    }
  }
});
test("historical editor reset restores original colors/proportions and retains reference across navigation", () => {
  const palette=historicalComposition(WADA_PALETTES.find(p=>p.originalColorCount===4)!);
  let state=createEditorState(); state=editorReducer(state,{type:'select-palette',palette});
  let c=activeComposition(state)!;
  const originalId=c.id;
  state=editorReducer(state,{type:'resize',splitId:c.layout.id,ratio:0.6});
  assert.ok(isAdaptation(activeComposition(state)!));
  state=editorReducer(state,{type:'select-color',colorId:c.colors[0].id});
  state=editorReducer(state,{type:'remove'});
  assert.ok(isAdaptation(activeComposition(state)!));
  state=editorReducer(state,{type:'reset'}); c=activeComposition(state)!;
  assert.equal(c.id,originalId); assert.equal(c.colors.length,4); assert.ok(!isAdaptation(c));
  assert.deepEqual(computeLayout(c.layout).regions.map(r=>r.width*r.height),[0.5,0.25,0.125,0.125]);
  assert.equal(state.selectedColorId,null); valid(c);
  for(let i=0;i<3;i++) {
    c=addColor(editorComposition(historicalComposition(WADA_PALETTES[i])), '#111111');
    const calls:string[]=[];
    drawComposition({fillStyle:'',clearRect(){},fillRect(){calls.push(this.fillStyle);}} as unknown as CanvasRenderingContext2D,c);
    assert.deepEqual(calls,c.colors.map(color=>color.hex));
  }
});
test("serialization preserves provenance, supports older documents, and rejects forged historical metadata", () => {
  const c=editorComposition(historicalComposition(WADA_PALETTES[0])); valid(c);
  const reordered=JSON.parse(serializeComposition(c));
  reordered.historical=Object.fromEntries(Object.entries(reordered.historical).reverse());
  reordered.historical.colors=reordered.historical.colors.map((color:Record<string,unknown>)=>Object.fromEntries(Object.entries(color).reverse()));
  assert.deepEqual(deserializeComposition(JSON.stringify(reordered)),c);
  const legacy=JSON.parse(serializeComposition(fixture())); delete legacy.currentColorCount;
  assert.deepEqual(deserializeComposition(JSON.stringify(legacy)),legacy);
  for(const mutate of [
    (v:any)=>{v.historical.colors[0].hex='#000000';},
    (v:any)=>{v.colors[0].origin='generated';},
    (v:any)=>{v.colors[0].hex='#000000';},
    (v:any)=>{v.currentColorCount=6;},
    (v:any)=>{v.extensionIndex=-1;},
    (v:any)=>{v.source='other';},
  ]) {
    const bad=JSON.parse(serializeComposition(c)); mutate(bad);
    assert.throws(()=>deserializeComposition(JSON.stringify(bad)));
  }
});

test("per-region removal targets its own color independently of selection and respects the minimum", () => {
  let state = createEditorState();
  state = editorReducer(state, { type: "select-palette", palette: state.suggestions.find(palette => palette.colors.length === 3)! });
  const original = activeComposition(state)!;
  const selectedId = original.colors[0].id;
  state = editorReducer(state, { type: "select-color", colorId: selectedId });
  state = editorReducer(state, { type: "add", hex: nextColor(original) });
  state = editorReducer(state, { type: "select-color", colorId: selectedId });
  const before = activeComposition(state)!;
  const removedId = before.colors[1].id;
  state = editorReducer(state, { type: "remove", colorId: removedId });
  const after = activeComposition(state)!;
  assert.equal(after.colors.length, 3);
  assert.equal(state.selectedColorId, selectedId);
  assert.deepEqual(after.colors, before.colors.filter(c => c.id !== removedId));
  assert.equal(after.historical, before.historical);
  valid(after);
  state = editorReducer(state, { type: "remove", colorId: selectedId });
  assert.equal(activeComposition(state), after);
  assert.equal(state.selectedColorId, selectedId);
});

test("Explore and Saved retain their editor origin, drafts, suggestions, and theme", () => {
  let state = createEditorState();
  assert.equal(state.sectionView, "explore");
  const suggestions = state.suggestions;
  const palette = suggestions[0];
  state = editorReducer(state, { type: "select-palette", palette });
  state = editorReducer(state, { type: "color", colorId: activeComposition(state)!.colors[0].id, hex: "#123456" });
  const draft = activeComposition(state)!;
  state = editorReducer(state, { type: "back" });
  assert.equal(state.sectionView, "explore");
  state = editorReducer(state, { type: "section", view: "saved" });
  const application = applicationReducer(createApplicationState(), { type: "theme" });
  state = editorReducer(state, { type: "open-saved", composition: deserializeComposition(serializeComposition(draft)) });
  assert.deepEqual(activeComposition(state), draft);
  const snapshot = serializeComposition(draft);
  state = editorReducer(state, { type: "resize", splitId: draft.layout.id, ratio: 0.64 });
  state = editorReducer(state, { type: "color", colorId: draft.colors[0].id, hex: "#ABCDEF" });
  const edited = activeComposition(state)!;
  assert.equal(edited.id, draft.id);
  assert.equal(serializeComposition(draft), snapshot);
  assert.deepEqual(edited.historical, draft.historical);
  state = editorReducer(state, { type: "back" });
  assert.equal(state.view, "palettes");
  assert.equal(state.sectionView, "saved");
  assert.equal(state.selectedColorId, null);
  assert.equal(state.suggestions, suggestions);
  assert.equal(application.theme, "light");
  state = editorReducer(state, { type: "section", view: "explore" });
  state = editorReducer(state, { type: "select-palette", palette });
  assert.deepEqual(activeComposition(state), edited);
  assert.equal(state.sectionView, "explore");
  state = editorReducer(state, { type: "clear-account" });
  assert.equal(state.sectionView, "explore");
  assert.deepEqual(state.drafts, {});
  assert.equal(application.theme, "light");
});


import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server.browser";
import { SectionNavigation } from "../src/nuance/components/SectionNavigation";
import { SavedCompositions } from "../src/nuance/components/SavedCompositions";
import { AccountDialog } from "../src/nuance/components/AccountDialog";
import type { Account } from "../src/nuance/account/useAccount";

function accountFixture(overrides: Partial<Account> = {}): Account {
  return { configured: true, user: { id: "owner", email: "owner@example.com" }, authLoading: false, dataLoading: false,
    firstName: "Owner", lastName: "", displayName: "Owner", avatar: { url: undefined, loading: false, error: "", reload: async () => {}, upload: async () => {}, remove: async () => {} },
    error: "", authError: "", recovery: "none", profile: { id: "owner", display_name: "Owner" }, saved: [], ...overrides } as Account;
}
const noop = () => {};
function savedMarkup(account: Account) {
  return renderToStaticMarkup(createElement(SavedCompositions, { account, onOpen: noop, onExplore: noop, onSignIn: noop }));
}

test("Saved renders actual records, accurate previews, accessible actions, and a derived count", () => {
  let composition = editorComposition(historicalComposition(WADA_PALETTES[0]));
  composition = resizeSplit(composition, composition.layout.id, 0.67);
  composition = updateColor(composition, composition.colors[0].id, "#123456");
  const second = fixture();
  const saved = [composition, second].map(item => ({ id: item.id, updatedAt: new Date().toISOString(), composition: item }));
  const markup = savedMarkup(accountFixture({ saved }));
  assert.equal((markup.match(/<article/g) ?? []).length, 2);
  assert.ok(markup.includes('class="collection-grid saved-gallery__grid"'));
  assert.equal((markup.match(/data-delete-composition=/g) ?? []).length, 2);
  assert.match(markup, /2 \/ 8 saved/);
  assert.ok(markup.includes(paletteAttribution(composition)));
  assert.ok(markup.includes(`Delete ${paletteAttribution(composition)}`));
  assert.ok(markup.includes(`Edit ${composition.name}`));
  assert.ok(markup.includes('background:#123456'));
  const rect = computeLayout(composition.layout).regions[0];
  assert.ok(markup.includes(`width:calc(${rect.width * 100}% - var(--color-block-gap) / 2)`));
  assert.ok(markup.includes(`aspect-ratio:${composition.artwork.width} / ${composition.artwork.height}`));
  const afterDeletion = savedMarkup(accountFixture({ saved: saved.slice(1) }));
  assert.match(afterDeletion, /1 \/ 8 saved/);
  assert.equal((afterDeletion.match(/<article/g) ?? []).length, 1);
});

test("Saved distinguishes empty, signed-out, loading, and error states without placeholder cards", () => {
  const empty = savedMarkup(accountFixture());
  assert.match(empty, /No saved colors yet/); assert.match(empty, /Explore palettes/); assert.match(empty, /0 \/ 8 saved/);
  assert.ok(!empty.includes('<article'));
  const guest = savedMarkup(accountFixture({ user: null }));
  assert.match(guest, /Sign in to see/); assert.ok(!guest.includes('No saved colors yet'));
  const loading = savedMarkup(accountFixture({ dataLoading: true }));
  assert.match(loading, /Loading compositions/); assert.ok(!loading.includes('No saved colors yet'));
  const failed = savedMarkup(accountFixture({ error: "Could not load compositions." }));
  assert.match(failed, /role="alert"/); assert.match(failed, /Try again/); assert.ok(!failed.includes('No saved colors yet'));
});

test("Profile renders account controls without saved compositions or category tabs", () => {
  const markup = renderToStaticMarkup(createElement(AccountDialog, { account: accountFixture(), onClose: noop }));
  for (const label of ["Owner", "owner@example.com", "Edit name", "Edit picture", "Security", "Manage password and login", "Log out"]) assert.ok(markup.includes(label));
  assert.ok(!markup.includes('role="tab'));
  assert.ok(!markup.includes('palette-card'));
  assert.ok(!markup.includes('Back to library'));
});

test("section navigation exposes selected state and supports arrows, Home, and End", () => {
  const markup = renderToStaticMarkup(createElement(SectionNavigation, { value: "saved", onChange: noop, prefix: "color", label: "Color views" }));
  assert.match(markup, /role="tablist"/);
  assert.match(markup, /aria-selected="true" aria-controls="color-saved-panel" tabindex="0"/);
  assert.match(markup, /aria-selected="false" tabindex="-1"/);
  for (const [value, key, expected] of [["explore", "ArrowRight", "saved"], ["saved", "ArrowLeft", "explore"], ["saved", "Home", "explore"], ["explore", "End", "saved"]] as const) {
    let selected = "", focused = "", prevented = false;
    const navigation = SectionNavigation({ value, onChange: next => { selected = next; }, prefix: "color", label: "Color views" });
    navigation.props.onKeyDown({ key, preventDefault() { prevented = true; }, currentTarget: { querySelector(selector: string) { return { focus() { focused = selector; } }; } } });
    assert.equal(selected, expected); assert.equal(prevented, true); assert.equal(focused, `[data-view="${expected}"]`);
  }
});


test("Edit resumes the exact draft after browsing both libraries and Back retains its origin", () => {
  let state = createEditorState();
  assert.equal(editorReducer(state, { type: "resume-editor" }), state);
  const palette = state.suggestions[0];
  state = editorReducer(state, { type: "select-palette", palette });
  state = editorReducer(state, { type: "color", colorId: activeComposition(state)!.colors[0].id, hex: "#123456" });
  const draft = activeComposition(state)!;
  state = editorReducer(state, { type: "section", view: "saved" });
  state = editorReducer(state, { type: "resume-editor" });
  assert.equal(state.view, "editor"); assert.equal(activeComposition(state), draft);
  state = editorReducer(state, { type: "back" });
  assert.equal(state.sectionView, "explore");
  state = editorReducer(state, { type: "open-saved", composition: draft });
  state = editorReducer(state, { type: "resize", splitId: draft.layout.id, ratio: 0.65 });
  const editedSave = activeComposition(state)!;
  state = editorReducer(state, { type: "section", view: "explore" });
  state = editorReducer(state, { type: "resume-editor" });
  assert.equal(activeComposition(state), editedSave);
  state = editorReducer(state, { type: "back" });
  assert.equal(state.sectionView, "saved");
  state = editorReducer(state, { type: "clear-account" });
  assert.equal(editorReducer(state, { type: "resume-editor" }), state);
});

test("Edit appears only with an open draft and participates in keyboard navigation", () => {
  const base = { onChange: noop, prefix: "color", label: "Color views" };
  const initial = renderToStaticMarkup(createElement(SectionNavigation, { ...base, value: "explore" }));
  assert.ok(!initial.includes('data-view="edit"'));
  const editing = renderToStaticMarkup(createElement(SectionNavigation, { ...base, value: "edit", hasDraft: true }));
  assert.match(editing, /data-view="edit" aria-selected="true" aria-controls="color-edit-panel" tabindex="0"/);
  for (const [value, key, expected] of [["saved", "ArrowRight", "edit"], ["edit", "ArrowRight", "explore"], ["explore", "ArrowLeft", "edit"], ["edit", "ArrowLeft", "saved"], ["explore", "End", "edit"], ["edit", "Home", "explore"]] as const) {
    let selected = "", focused = "";
    const navigation = SectionNavigation({ ...base, value, hasDraft: true, onChange: next => { selected = next; } });
    navigation.props.onKeyDown({ key, preventDefault() {}, currentTarget: { querySelector(selector: string) { return { focus() { focused = selector; } }; } } });
    assert.equal(selected, expected); assert.equal(focused, `[data-view="${expected}"]`);
  }
});


import { compositionContent } from "../src/nuance/state/compositionChanges";
import { SwitchCompositionDialog } from "../src/nuance/components/SwitchCompositionDialog";

test("navigation preserves complete working content without ever selecting a default palette", () => {
  let state = createEditorState();
  assert.equal(activeComposition(state), undefined);
  state = editorReducer(state, { type: "resume-editor" });
  assert.equal(state.view, "palettes");
  state = editorReducer(state, { type: "select-palette", palette: state.suggestions[17] });
  assert.equal(hasUnsavedChanges(state), false);
  state = editorReducer(state, { type: "color", colorId: activeComposition(state)!.colors[0].id, hex: "#010203" });
  state = editorReducer(state, { type: "add", hex: "#112233" });
  state = editorReducer(state, { type: "resize", splitId: activeComposition(state)!.layout.id, ratio: 0.63 });
  const working = activeComposition(state)!;
  assert.equal(hasUnsavedChanges(state), true);
  for (const view of ["explore", "saved", "explore", "saved"] as const) {
    state = editorReducer(state, { type: "section", view });
    assert.equal(activeComposition(state), working);
    assert.equal(state.pendingSelection, null);
    state = editorReducer(state, { type: "resume-editor" });
    assert.equal(state.view, "editor");
    assert.equal(activeComposition(state), working);
    assert.equal(hasUnsavedChanges(state), true);
  }
});

test("replacing dirty work requires confirmation for selections from either library", () => {
  for (const kind of ["palette", "saved"] as const) {
    let state = createEditorState();
    const [first, second] = state.suggestions;
    state = editorReducer(state, { type: "select-palette", palette: first });
    const clean = activeComposition(state)!;
    state = editorReducer(state, { type: "color", colorId: clean.colors[0].id, hex: "#123456" });
    const modified = activeComposition(state)!;
    state = editorReducer(state, { type: "section", view: kind === "palette" ? "explore" : "saved" });
    const target = kind === "palette" ? second : fixture();
    const selection = kind === "palette" ? { type: "select-palette" as const, palette: target }
      : { type: "open-saved" as const, composition: target };
    state = editorReducer(state, selection);
    assert.equal(state.pendingSelection?.composition, target);
    assert.equal(activeComposition(state), modified);
    state = editorReducer(state, { type: "cancel-switch" });
    assert.equal(state.pendingSelection, null);
    assert.equal(state.view, "editor");
    assert.equal(activeComposition(state), modified);
    assert.equal(hasUnsavedChanges(state), true);
    state = editorReducer(state, selection);
    state = editorReducer(state, { type: "discard-and-switch" });
    assert.equal(state.pendingSelection, null);
    assert.equal(state.view, "editor");
    assert.equal(hasUnsavedChanges(state), false);
    assert.notEqual(activeComposition(state)!.id, modified.id);
    assert.equal(state.drafts[first.id], clean);
    if (kind === "saved") assert.equal(activeComposition(state), target);
    else assert.deepEqual(activeComposition(state)!.historical, target.historical);
  }
});

test("clean sessions switch immediately and successful saves establish a new baseline", () => {
  let state = createEditorState();
  const [first, second] = state.suggestions;
  state = editorReducer(state, { type: "select-palette", palette: first });
  state = editorReducer(state, { type: "select-palette", palette: second });
  assert.equal(state.pendingSelection, null);
  assert.deepEqual(activeComposition(state)!.historical, second.historical);
  state = editorReducer(state, { type: "color", colorId: activeComposition(state)!.colors[0].id, hex: "#123456" });
  const submitted = activeComposition(state)!;
  state = editorReducer(state, { type: "save-succeeded", composition: submitted });
  assert.equal(hasUnsavedChanges(state), false);
  state = editorReducer(state, { type: "section", view: "saved" });
  state = editorReducer(state, { type: "resume-editor" });
  assert.equal(activeComposition(state), submitted);
  assert.equal(hasUnsavedChanges(state), false);
  state = editorReducer(state, { type: "select-palette", palette: first });
  assert.equal(state.pendingSelection, null);
});

test("dirty detection ignores timestamps, navigation, selection, and restored geometry or colors", () => {
  let state = editorReducer(createEditorState(), { type: "open-saved", composition: fixture() });
  const original = activeComposition(state)!;
  const application = applicationReducer(createApplicationState(), { type: "theme" });
  state = editorReducer(state, { type: "select-color", colorId: original.colors[0].id });
  state = editorReducer(state, { type: "section", view: "explore" });
  state = editorReducer(state, { type: "resume-editor" });
  assert.equal(hasUnsavedChanges(state), false);
  assert.equal(compositionContent(original), compositionContent({ ...original, updatedAt: "2099-01-01T00:00:00.000Z" }));
  state = editorReducer(state, { type: "color", colorId: original.colors[0].id, hex: "#123456" });
  assert.equal(hasUnsavedChanges(state), true);
  state = editorReducer(state, { type: "color", colorId: original.colors[0].id, hex: original.colors[0].hex });
  assert.equal(hasUnsavedChanges(state), false);
  state = editorReducer(state, { type: "resize", splitId: original.layout.id, ratio: 0.67 });
  assert.equal(hasUnsavedChanges(state), true);
  state = editorReducer(state, { type: "resize", splitId: original.layout.id, ratio: 0.5 });
  assert.equal(hasUnsavedChanges(state), false);
  const historical = historicalComposition(WADA_PALETTES.find(p => p.originalColorCount === 3)!);
  state = editorReducer(createEditorState(), { type: "select-palette", palette: historical });
  state = editorReducer(state, { type: "resize", splitId: activeComposition(state)!.layout.id, ratio: 0.67 });
  state = editorReducer(state, { type: "reset" });
  assert.equal(hasUnsavedChanges(state), false);
});

test("saved composition edits retain identity and never mutate the saved snapshot", () => {
  const persisted = fixture();
  const snapshot = serializeComposition(persisted);
  let state = editorReducer(createEditorState(), { type: "open-saved", composition: persisted });
  state = editorReducer(state, { type: "color", colorId: persisted.colors[0].id, hex: "#123456" });
  const modified = activeComposition(state)!;
  assert.equal(modified.id, persisted.id);
  assert.equal(serializeComposition(persisted), snapshot);
  state = editorReducer(state, { type: "section", view: "saved" });
  state = editorReducer(state, { type: "open-saved", composition: persisted });
  assert.equal(state.pendingSelection, null);
  assert.equal(activeComposition(state), modified);
  assert.equal(hasUnsavedChanges(state), true);
  state = editorReducer(state, { type: "save-succeeded", composition: modified });
  assert.equal(activeComposition(state)!.id, persisted.id);
  assert.equal(hasUnsavedChanges(state), false);
  assert.equal(serializeComposition(persisted), snapshot);
});

test("save completion cleans only the submitted snapshot and preserves later edits", () => {
  let state = editorReducer(createEditorState(), { type: "open-saved", composition: fixture() });
  const original = activeComposition(state)!;
  state = editorReducer(state, { type: "color", colorId: original.colors[0].id, hex: "#123456" });
  const submitted = activeComposition(state)!;
  state = editorReducer(state, { type: "color", colorId: original.colors[0].id, hex: "#ABCDEF" });
  const later = activeComposition(state)!;
  state = editorReducer(state, { type: "section", view: "explore" });
  state = editorReducer(state, { type: "save-succeeded", composition: submitted });
  assert.equal(state.view, "palettes");
  assert.equal(activeComposition(state), later);
  assert.equal(hasUnsavedChanges(state), true);
  state = editorReducer(state, { type: "select-palette", palette: state.suggestions[0] });
  state = editorReducer(state, { type: "discard-and-switch" });
  assert.equal(state.drafts[`saved:${original.id}`], submitted);
});

test("switch confirmation uses the existing modal styling and explicit cancel/discard actions", () => {
  const markup = renderToStaticMarkup(createElement(SwitchCompositionDialog, { onCancel: noop, onDiscard: noop }));
  assert.match(markup, /class="account-dialog"/);
  assert.match(markup, /aria-labelledby=/);
  assert.match(markup, /aria-describedby=/);
  assert.match(markup, /Your current composition has unsaved changes. Switch palettes and discard these changes\?/);
  assert.match(markup, />Cancel</);
  assert.match(markup, />Discard &amp; Switch</);
});

import { SectionLayout } from "../src/nuance/components/SectionLayout";
import { Navigation } from "../src/nuance/components/Navigation";

test("shared section layout exposes generic content, labelled heading, and live feedback", () => {
  const markup = renderToStaticMarkup(createElement(SectionLayout, {
    title: "Example section", headingId: "example-heading", description: "Section description", notice: "Changes saved.",
    navigation: createElement("nav", { "aria-label": "Example views" }, "Browse"),
    children: createElement("form", { "aria-label": "Example form" }, "Section content"),
  }));
  assert.match(markup, /<section class="section-layout" aria-labelledby="example-heading">/);
  assert.match(markup, /<h1 id="example-heading" tabindex="-1">Example section<\/h1>/);
  assert.match(markup, /aria-label="Example form"/);
  assert.match(markup, /role="status">Changes saved\./);
  assert.ok(markup.indexOf('Example section') < markup.indexOf('Section description'));
  assert.ok(markup.indexOf('Section description') < markup.indexOf('Section content'));
});

test("global navigation exposes four singular destinations and identifies one active section", () => {
  const markup = renderToStaticMarkup(createElement(Navigation, { activeSection: "colors" }));
  assert.equal((markup.match(/aria-current="page"/g) ?? []).length, 1);
  assert.equal((markup.match(/disabled=""/g) ?? []).length, 1);
  assert.match(markup, /aria-label="Design exploration"/);
  assert.deepEqual(DESIGN_CATEGORIES.map(({label})=>label), ["Color", "Type", "Form", "Design"]);
  assert.equal((markup.match(/<button/g) ?? []).length, 4);
});

import { FormSection } from "../src/nuance/components/FormSection";
import { FormStudySwitcher } from "../src/nuance/components/form/FormStudySwitcher";
import { FORM_GROUPS, canSaveFormConfiguration, type SavedFormConfiguration } from "../src/nuance/domain/form";
import { DesignsSection } from "../src/nuance/components/DesignsSection";
import { FOUNDATION_SECTIONS } from "../src/nuance/domain/sections";
import { DESIGN_CATEGORIES } from "../src/nuance/domain/categories";

test("application navigation and theme remain independent of a modified Color editing session", () => {
  let application = createApplicationState();
  let color = editorReducer(createEditorState(), { type: "select-palette", palette: historicalComposition(WADA_PALETTES[0]) });
  color = editorReducer(color, { type: "color", colorId: activeComposition(color)!.colors[0].id, hex: "#123456" });
  const snapshot = serializeComposition(activeComposition(color)!);
  for (const section of DESIGN_CATEGORIES) {
    application = applicationReducer(application, { type: "navigate", section: section.id });
    application = applicationReducer(application, { type: "theme" });
    assert.equal(application.activeSection, section.id);
    assert.equal(serializeComposition(activeComposition(color)!), snapshot);
    assert.equal(hasUnsavedChanges(color), true);
    assert.equal(color.view, "editor");
  }
  application = applicationReducer(application, { type: "navigate", section: "colors" });
  assert.equal(application.activeSection, "colors");
  assert.equal(application.theme, "dark");
});

test("Form discovery enables layout foundations including grids, containers and density, with states inside buttons", () => {
  const markup = renderToStaticMarkup(createElement(FormSection, { studies: emptyFormStudies, hidden: false, onViewChange: noop }));
  assert.ok(markup.includes(FOUNDATION_SECTIONS.form.descriptions.explore));
  for (const group of FORM_GROUPS) {
    assert.ok(markup.includes(`id="form-explore-${group.id}"`));
    assert.ok(!markup.includes(group.subtitle));
    assert.ok(!markup.includes(group.description));
  }
  const buttons = markup.match(/<button[^>]*class="form-setting form-setting--tile"[\s\S]*?<\/button>/g) ?? [];
  assert.equal(buttons.length, 24);
  for (const name of ["Iconography", "Inputs", "Selections"]) {
    const tile = buttons.find(button => button.includes(`aria-label="${name}"`));
    assert.ok(tile?.includes('aria-disabled="true"'));
    assert.ok(tile?.includes("Coming soon"));
  }
  assert.ok(markup.includes("Controls &amp; Behavior"));
  const available = buttons.filter(button => !button.includes('aria-disabled="true"'));
  assert.equal(available.length, 11);
  for (const name of ["Size &amp; Space", "Grids", "Containers", "Density", "Radii", "Borders", "Shadows", "Buttons", "Surface treatment", "Gradients", "Alignment"]) assert.ok(available.some(button => button.includes(name)));
  assert.ok(!buttons.some(button => button.includes("Interaction states")));
  assert.ok(!markup.includes('id="form-edit-tab"'));
  assert.ok(!markup.includes('id="form-saved-tab"'));
  assert.ok(!markup.includes('id="form-saved-panel"'));
});

test("Form scheme switcher shows only the current component's names and keeps creation and deletion local", () => {
  const first = createSizingStudy(crypto.randomUUID(), "Standard", createSizingConfiguration());
  const second = createSizingStudy(crypto.randomUUID(), "Dynamic", createSizingConfiguration());
  const other = createRadiiStudy(crypto.randomUUID(), "Rounded", createRadiiConfiguration());
  const markup = renderToStaticMarkup(createElement(FormStudySwitcher, { setting: "sizing", items: [first, other, second], currentId: first.id,
    busy: false, onOpen: noop, onNew: noop, onDelete: noop }));
  assert.ok(markup.indexOf("Dynamic") < markup.indexOf("Standard"));
  assert.ok(!markup.includes("Rounded"));
  assert.ok(markup.includes("2/2"));
  assert.match(markup, /aria-label="Saved Size &amp; Space"/);
  assert.match(markup, /aria-label="Edit Standard"[^>]*aria-pressed="true"/);
  assert.match(markup, /aria-label="Delete Standard"/);
  assert.match(markup, /aria-label="New Size &amp; Space"/);
  assert.ok(!markup.includes("form-groups"));
});

test("Form allows two configurations per component and updates at capacity", () => {
  const saved: SavedFormConfiguration[] = Array.from({ length: 2 }, (_, index) => ({
    id: `spacing-${index}`, setting: "spacing", name: `Spacing ${index}`, values: {},
  }));
  const next: SavedFormConfiguration = { id: "new", setting: "spacing", name: "New spacing", values: {} };
  assert.equal(canSaveFormConfiguration(saved, next), false);
  assert.equal(canSaveFormConfiguration(saved, { ...next, id: "spacing-0" }), true);
  assert.equal(canSaveFormConfiguration(saved, { ...next, setting: "radii" }), true);
  assert.equal(canSaveFormConfiguration(saved.slice(1), next), true);
});

function designsMarkup(account: Account) {
  return renderToStaticMarkup(createElement(DesignsSection, { designs: emptySavedDesigns, favorites: emptyTypefaceFavorites, studies: emptyFormStudies, account, hidden: false, onSavedColors: noop,
    onExploreColors: noop, onVisit: noop, onSignIn: noop }));
}

test("Design preserves desktop editing columns and independent template controls", () => {
  const markup = designsMarkup(accountFixture());
  assert.match(markup, /class="design-ingredient-grid"/);
  assert.equal((markup.match(/aria-haspopup="dialog"/g) ?? []).length, 12);
  for (const label of ["Grids configuration", "Containers configuration", "Density configuration"]) assert.ok(markup.includes(`aria-label="${label}"`));
  assert.ok(!markup.includes('aria-label="Interaction states configuration"'));
  assert.ok(!markup.includes('id="design-colors-heading"'));
  assert.ok(!markup.includes('id="design-types-heading"'));
  assert.ok(!markup.includes('id="design-form-heading"'));
  assert.match(markup, /id="designs-explore-tab"/);
  assert.match(markup, /id="designs-saved-tab"/);
  assert.match(markup, /id="designs-edit-tab"[^>]*aria-selected="true"/);
  assert.match(markup, /data-template="landing"/);
  assert.ok(!markup.match(/id="designs-edit-panel"[^>]*hidden/), "Design opens directly in its landing-page editor");
  assert.ok(!markup.includes('<h2>Preview</h2>'));
  assert.ok(markup.indexOf('aria-label="Design actions"') < markup.indexOf('class="designs-workspace"'));
  assert.ok(markup.indexOf('class="designs-preview-panel"') < markup.indexOf('aria-label="Preview template"'));
  assert.ok(!markup.includes('aria-label="Design settings"'));
  assert.match(markup, /aria-label="Preview controls"/);
  assert.match(markup, /aria-label="Preview settings"/);
  assert.match(markup, /aria-label="Reload design"/);
  assert.match(markup, /aria-label="More design actions"/);
  assert.ok(!markup.includes('design-preview__toolbar'));
  assert.match(markup, /aria-label="Design actions"/);
  assert.match(markup, /aria-label="Design ingredients"/);
  assert.ok(!markup.includes("design-workspace-choose-tab"));
  assert.ok(!markup.includes("data-mobile-view"));
  assert.match(markup, /aria-label="Preview template"/);
  assert.ok(!markup.includes('palette-card'));
  assert.ok(!markup.includes('aria-label="Layout density"'));
  assert.ok(!markup.includes('aria-label="Button preview size"'));
  assert.ok(!markup.includes('aria-label="Export design"'), "secondary actions stay inside the closed menu");
});

test("Design keeps library choices inside modals rather than displaying them in the ingredient grid", () => {
  const composition = fixture();
  const markup = designsMarkup(accountFixture({ saved: [{ id: composition.id, updatedAt: composition.updatedAt, composition }] }));
  assert.match(markup, /aria-label="Color palette"/);
  assert.match(markup, /aria-label="Typeface"/);
  assert.ok(!markup.includes('role="combobox"'));
  assert.ok(!markup.includes('role="dialog"'), "No picker is mounted until requested");
  assert.ok(!markup.includes("draggable="));
});

test("plain HTTP LAN previews initialize and edit with secure UUIDs when randomUUID is unavailable",()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");
  const secureRandom=crypto.getRandomValues.bind(crypto);
  Object.defineProperty(globalThis,"crypto",{configurable:true,value:{getRandomValues:secureRandom}});
  try{
    const state=createEditorState();
    assert.ok(state.suggestions.length>0);
    const draft=cloneComposition(state.suggestions[0]);
    const expanded=addColor(editorComposition(draft),"#123456");
    const nodes:string[]=[];
    const collect=(node:Composition["layout"])=>{nodes.push(node.id);if(node.kind==="split"){collect(node.first);collect(node.second);}};
    collect(expanded.layout);
    const ids=[expanded.id,...expanded.colors.map(color=>color.id),...nodes];
    assert.equal(new Set(ids).size,ids.length);
    for(const id of ids)assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(deserializeComposition(serializeComposition(expanded)).id,expanded.id);
  }finally{
    if(previous)Object.defineProperty(globalThis,"crypto",previous);
    else delete (globalThis as Record<string,unknown>).crypto;
  }
});


import { validateAvatarFile, MAX_AVATAR_BYTES } from "../src/nuance/account/avatar";
test("avatar validation rejects empty, oversized and unsupported files before upload", () => {
  assert.throws(() => validateAvatarFile({ size: 0, type: "image/png" }), /not empty/);
  assert.throws(() => validateAvatarFile({ size: MAX_AVATAR_BYTES + 1, type: "image/png" }), /up to 2 MB/);
  assert.throws(() => validateAvatarFile({ size: 100, type: "image/svg+xml" }), /JPEG, PNG, or WebP/);
  for (const type of ["image/jpeg", "image/png", "image/webp"]) validateAvatarFile({ size: MAX_AVATAR_BYTES, type });
});

import { designIsReady } from "../src/nuance/domain/designReadiness";
import { WelcomeScreen } from "../src/nuance/components/WelcomeScreen";

test("Design requires saved work in all three libraries and a loaded, healthy account", () => {
  const ready = { signedIn: true, loading: false, error: false, colors: 1, fonts: 1, forms: 1 };
  for (let mask = 0; mask < 8; mask++) {
    assert.equal(designIsReady({ ...ready, colors: mask & 1, fonts: mask & 2, forms: mask & 4 }), mask === 7);
  }
  assert.equal(designIsReady({ ...ready, signedIn: false }), false);
  assert.equal(designIsReady({ ...ready, loading: true }), false);
  assert.equal(designIsReady({ ...ready, error: true }), false);
  assert.equal(designIsReady({ ...ready, forms: 0 }), false, "Deleting the last Form study locks Design again");
});

test("Welcome is the initial home and presents actionable ingredients with a disabled Design explanation", () => {
  assert.equal(createApplicationState().activeSection, "welcome");
  const markup = renderToStaticMarkup(createElement(WelcomeScreen, { hidden: false, designReady: false, onVisit: noop }));
  for (const action of ["Explore Color", "Explore Type", "Explore Form"]) assert.ok(markup.includes(`aria-label="${action}"`));
  for (const title of ["Color", "Type", "Form", "Design"]) assert.ok(markup.includes(`<h3>${title}</h3>`));
  assert.match(markup, /disabled="" aria-label="View Design" aria-describedby="design-unlock-requirement"/);
  assert.match(markup, /Unlocks after you save colors, fonts and forms/);
  const unlocked = renderToStaticMarkup(createElement(WelcomeScreen, { hidden: false, designReady: true, onVisit: noop }));
  assert.ok(!unlocked.includes('disabled=""'));
  assert.ok(!unlocked.includes("Not available yet"));
  const navigation = renderToStaticMarkup(createElement(Navigation, { activeSection: "colors", designReady: true }));
  assert.ok(!navigation.includes('disabled=""'));
});

import { createDesignSelection, designSelectionReducer, reconcileDesignSelection } from "../src/nuance/state/design";

test("Design choices replace within their own ingredient group and keep source libraries untouched", () => {
  const initial = createDesignSelection("alice");
  let state = designSelectionReducer(initial, { type: "color", ownerId: "alice", id: "palette-1" });
  state = designSelectionReducer(state, { type: "typeface", ownerId: "alice", id: "font-1" });
  state = designSelectionReducer(state, { type: "form", ownerId: "alice", setting: "sizing", id: "size-1" });
  state = designSelectionReducer(state, { type: "form", ownerId: "alice", setting: "spacing", id: "space-1" });
  state = designSelectionReducer(state, { type: "color", ownerId: "alice", id: "palette-2" });
  state = designSelectionReducer(state, { type: "form", ownerId: "alice", setting: "sizing", id: "size-2" });
  assert.deepEqual(state, { ownerId: "alice", colorId: "palette-2", typefaceId: "font-1", formIds: { sizing: "size-2" } });
  assert.deepEqual(initial, createDesignSelection("alice"));
  assert.equal(designSelectionReducer(state, { type: "color", ownerId: "alice", id: "palette-2" }), state, "Choosing the same option leaves the selection unchanged");
});

test("Design choices discard removed ingredients and never cross account ownership", () => {
  const selected = { ownerId: "alice", colorId: "palette", typefaceId: "font", formIds: { sizing: "size", spacing: "space" } };
  const libraries = { colors: [{ id: "palette" }], typefaces: [{ id: "font" }], forms: [{ id: "size", setting: "sizing" as const }, { id: "space", setting: "spacing" as const }] };
  assert.equal(reconcileDesignSelection(selected, "alice", libraries), selected, "Stable saved IDs preserve choices through edits and navigation");
  const cleared = designSelectionReducer(selected, { type: "sync", ownerId: "alice", libraries: { ...libraries, typefaces: [], forms: [{ id: "space", setting: "spacing" }] } });
  assert.deepEqual(cleared, { ownerId: "alice", colorId: "palette", typefaceId: null, formIds: { spacing: "space" } });
  assert.deepEqual(reconcileDesignSelection(cleared, "alice", libraries), cleared, "Readding a deleted ingredient does not silently reselect it");
  assert.deepEqual(reconcileDesignSelection(selected, "bob", libraries), createDesignSelection("bob"));
  assert.deepEqual(reconcileDesignSelection(selected, null, libraries), createDesignSelection(null));
  assert.deepEqual(designSelectionReducer(selected, { type: "typeface", ownerId: "bob", id: "font-2" }), { ...createDesignSelection("bob"), typefaceId: "font-2" });
});


import { previewColors, previewContrast, previewSizing } from "../src/nuance/domain/designPreview";
import { createSizingStudy, formSizingIssues } from "../src/nuance/domain/formStudies";

test("Preview palette roles keep text readable without changing saved colors", () => {
  for (const hexes of [["#000000", "#101010", "#222222"], ["#FFFFFF", "#EEEEEE", "#DDDDDD"], ["#777777", "#787878", "#797979"], ["#F05A28", "#004E64", "#F4D35E"]]) {
    const composition = createComposition(hexes, "Preview contrast test");
    const before = serializeComposition(composition);
    const theme = previewColors(composition);
    assert.ok(previewContrast(theme.background, theme.ink) >= 4.5);
    assert.ok(previewContrast(theme.surface, theme.ink) >= 4.5);
    assert.ok(previewContrast(theme.surface, theme.muted) >= 4.5);
    assert.ok(previewContrast(theme.accent, theme.accentInk) >= 4.5);
    assert.ok(hexes.includes(theme.accent));
    assert.equal(serializeComposition(composition), before);
  }
});

test("Preview dimensions derive from saved Sizing tokens and remain usable for extreme scales", () => {
  const defaultScale = previewSizing();
  const study = createSizingStudy(crypto.randomUUID(), "Compact", { ...createSizingConfiguration(), maxSize: 72, steps: 8, precision: 2 });
  const before = JSON.stringify(study);
  assert.notDeepEqual(previewSizing(study), defaultScale);
  assert.equal(JSON.stringify(study), before);
  for (const maxSize of [12, 4096]) {
    const extreme = createSizingStudy(crypto.randomUUID(), "Extreme", { ...createSizingConfiguration(), maxSize });
    const scale = previewSizing(extreme);
    assert.ok(scale.gap >= 6 && scale.gap <= 20);
    assert.ok(scale.padding >= 12 && scale.padding <= 32);
    assert.ok(scale.control >= 30 && scale.control <= 48);
  }
});


import { readDesign, validDesignName, MAX_SAVED_DESIGNS } from "../src/nuance/domain/designs";
import { readSavedDesign } from "../src/nuance/account/designRepository";
import { selectTypeface } from "../src/nuance/domain/typefaces";

test("saved designs snapshot all ingredients and validate their format", () => {
  const source = { schemaVersion: 1, id: "44444444-4444-4444-8444-444444444444", name: "  My design  ", template: "dashboard",
    color: fixture(), typeface: selectTypeface("google-fonts:inter"), forms: [createSizingStudy("55555555-5555-4555-8555-555555555555", "Sizing", createSizingConfiguration())] };
  const saved = readDesign(source);
  assert.equal(MAX_SAVED_DESIGNS, 4);
  assert.equal(saved.name, "My design");
  assert.equal(saved.template, "dashboard");
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  assert.notEqual(saved.color, source.color);
  assert.notEqual(saved.forms[0], source.forms[0]);
  source.forms[0].name = "Changed source";
  source.color.colors[0].hex = "#FFFFFF";
  assert.equal(saved.forms[0].name, "Sizing");
  assert.notEqual(saved.color.colors[0].hex, source.color.colors[0].hex);
  assert.equal(validDesignName(" "), false);
  assert.equal(validDesignName("x".repeat(81)), false);
  for (const patch of [{ id: "bad" }, { schemaVersion: 2 }, { name: "" }, { template: "unknown" }, { forms: [] },
    { forms: [saved.forms[0], saved.forms[0]] }, { color: {} }, { typeface: { ...saved.typeface, fontId: "missing" } },
    { typeface: { ...saved.typeface, fontWeight: 123 } }]) assert.throws(() => readDesign({ ...saved, ...patch }));
  assert.deepEqual(readSavedDesign({ id: saved.id, document: saved, updated_at: "2026-12-03T12:00:00Z" }).document, saved);
  assert.throws(() => readSavedDesign({ id: "mismatch", document: saved, updated_at: "2026-12-03T12:00:00Z" }));
  assert.throws(() => readSavedDesign({ id: saved.id, document: saved, updated_at: "invalid" }));
});


import { createSpacingStudy } from "../src/nuance/domain/formStudies";
import { createSpacingConfiguration } from "../src/nuance/domain/spacing";

test("saved designs snapshot spacing mappings with their one sizing scale", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Base", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Spacing", createSpacingConfiguration());
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Combined", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [sizing, spacing] };
  const design = readDesign(draft);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(design))), design);
  spacing.values["gap-size-02"] = "size-12";
  assert.notDeepEqual(design.forms[1].values, spacing.values, "saved designs own immutable ingredient snapshots");
  assert.throws(() => readDesign({ ...draft, forms: [spacing] }), /Size & Space system/);
  assert.throws(() => readDesign(draft), /every token/);
  assert.equal(readDesign({ ...draft, forms: [sizing] }).forms.length, 1, "existing sizing-only designs remain readable");
});

import { createRadiiStudy } from "../src/nuance/domain/formStudies";
import { createRadiiConfiguration } from "../src/nuance/domain/radii";

test("saved designs snapshot sizing, spacing and radii together and reject missing scale references", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Sizing", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Spacing", createSpacingConfiguration());
  const radii = createRadiiStudy(crypto.randomUUID(), "Radii", createRadiiConfiguration());
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Combined", template: "dashboard", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [sizing, spacing, radii] };
  const design = readDesign(draft);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(design))), design);
  radii.values["radius-size-02"] = "size-12";
  assert.notDeepEqual(design.forms[2].values, radii.values);
  assert.throws(() => readDesign(draft), /every token/);
  assert.throws(() => readDesign({ ...draft, forms: [radii] }), /Size & Space system/);
  assert.equal(readDesign({ ...draft, forms: [sizing, spacing] }).forms.length, 2);
});


import { SavedDesignCard } from "../src/nuance/components/SavedDesignCard";

test("saved design cards derive their thumbnail and ingredient icons entirely from the saved snapshot", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Saved size", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Saved spacing", createSpacingConfiguration());
  const radii = createRadiiStudy(crypto.randomUUID(), "Saved corners", { ...createRadiiConfiguration(), "radius-size-01": "pill" });
  const document = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "My saved dashboard", template: "dashboard", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [sizing, spacing, radii] });
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document, updatedAt: "2026-12-04T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.match(markup, /<h3>My saved dashboard<\/h3>/);
  assert.match(markup, /data-template="dashboard"/);
  assert.match(markup, /--preview-radius-control:999px/);
  assert.match(markup, /aria-label="Color:/);
  assert.match(markup, /aria-label="Type: Inter/);
  assert.match(markup, /aria-label="Size &amp; Space: Saved size"/);
  assert.ok(!markup.includes('aria-label="Spacing:'), "legacy snapshot ingredients share one Size & Space identity");
  assert.match(markup, /aria-label="Radii: Saved corners"/);
  assert.match(markup, /aria-label="Open design My saved dashboard"/);
  assert.match(markup, /aria-label="Delete My saved dashboard"/);
  assert.ok(!markup.includes('id="design-template-'), "Thumbnails do not duplicate the live preview's tab IDs");
});

import { createBordersStudy } from "../src/nuance/domain/formStudies";
import { createBordersConfiguration } from "../src/nuance/domain/borders";

test("saved designs snapshot border settings with fixed widths or a compatible sizing scale", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Base", createSizingConfiguration());
  const borders = createBordersStudy(crypto.randomUUID(), "Border", createBordersConfiguration());
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Borders", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [borders] };
  const design = readDesign(draft);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(design))), design);
  borders.values.widths["border-size-02"] = "size-8";
  borders.values.style = "dotted";
  assert.notDeepEqual(design.forms[0].values, borders.values);
  assert.throws(() => readDesign(draft), /every token/);
  assert.equal(readDesign({ ...draft, forms: [sizing, borders] }).forms.length, 2);
});

test("type pairing commits both roles atomically, retains incomplete pair intent and clears on account changes", () => {
  const initial = { ...createDesignSelection("alice"), colorId: "palette", formIds: { sizing: "size" } };
  const paired = designSelectionReducer(initial, { type: "typography", ownerId: "alice", bodyId: "body", headingId: "heading" });
  assert.equal(paired.typefaceId, "body");
  assert.equal(paired.headingTypefaceId, "heading");
  assert.equal(paired.pairing, true);
  assert.deepEqual(paired.formIds, initial.formIds);
  const libraries = { colors: [{ id: "palette" }], typefaces: [{ id: "body" }, { id: "heading" }], forms: [{ id: "size", setting: "sizing" as const }] };
  assert.equal(reconcileDesignSelection(paired, "alice", libraries), paired);
  const missingHead = reconcileDesignSelection(paired, "alice", { ...libraries, typefaces: [{ id: "body" }] });
  assert.equal(missingHead.typefaceId, "body");
  assert.equal(missingHead.headingTypefaceId, null);
  assert.equal(missingHead.pairing, true, "Deleting a heading source must not silently switch to a single font");
  assert.equal(reconcileDesignSelection(missingHead, "alice", libraries).headingTypefaceId, null);
  assert.deepEqual(reconcileDesignSelection(paired, "bob", libraries), createDesignSelection("bob"));
  const single = designSelectionReducer(paired, { type: "typography", ownerId: "alice", bodyId: "body", headingId: null });
  assert.ok(!("headingTypefaceId" in single) && !("pairing" in single));
  assert.deepEqual(designSelectionReducer(paired, { type: "reset", ownerId: null }), createDesignSelection(null));
});

test("paired design snapshots validate both fonts, preserve weights and retain legacy single-font documents", () => {
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Typography", template: "landing", color: fixture(),
    typeface: { ...selectTypeface("google-fonts:inter"), fontWeight: 400 },
    headingTypeface: { ...selectTypeface("google-fonts:inter"), fontWeight: 700 },
    forms: [createBordersStudy(crypto.randomUUID(), "Borders", createBordersConfiguration())] };
  const saved = readDesign(draft);
  assert.equal(saved.typeface.fontWeight, 400);
  assert.equal(saved.headingTypeface!.fontWeight, 700);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  draft.headingTypeface.fontWeight = 500;
  assert.equal(saved.headingTypeface!.fontWeight, 700);
  const { headingTypeface, ...legacy } = draft;
  assert.ok(!("headingTypeface" in readDesign(legacy)));
  for (const invalid of [null, {}, { ...headingTypeface, fontId: "unknown" }, { ...headingTypeface, fontWeight: 123 }, { ...headingTypeface, registryVersion: 999 }]) {
    assert.throws(() => readDesign({ ...legacy, headingTypeface: invalid }));
  }
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-04T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.match(markup, /--preview-heading-weight:700/);
  assert.match(markup, /font-weight:400/);
  assert.match(markup, /Headings: Inter · 700/);
  assert.match(markup, /Body &amp; UI: Inter · 400/);
});


test("advanced typography snapshots validate role weights and exact positive sizing references", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Type scale", createSizingConfiguration());
  const typography = { body: { weight: 400, lineHeight: 1.6, letterSpacing: 0.015, sizeToken: "size-3" },
    headings: { weight: 700, lineHeight: 1.1, letterSpacing: -0.025, sizeToken: "size-6" } };
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Advanced type", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [sizing], typography };
  const saved = readDesign(draft);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  typography.body.lineHeight = 2;
  assert.equal(saved.typography!.body!.lineHeight, 1.6, "settings are cloned with the snapshot");
  const exact = sizing.resolvedTokens.find(token => token.name === "size-6")!.value;
  assert.equal(typographySize(saved.typography!.headings, sizing), exact);
  assert.equal(typographySize(saved.typography!.headings), undefined);
  assert.match(typographySizingIssue(saved.typography), /Choose a Size & Space system/);
  assert.match(typographySizingIssue({ body: { sizeToken: "size-12" } }, sizing), /size-12/);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-04T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.match(markup, /--preview-heading-weight:700/);
  assert.ok(markup.includes(`--preview-heading-size:${exact}px`));
  assert.match(markup, /--preview-body-height:1.6/);
  assert.match(markup, /--preview-heading-tracking:-0.025em/);
  for (const body of [{ sizeToken: "size-0" }, { sizeToken: "size-12" }, { sizeToken: "16px" }, { weight: 123 }, { lineHeight: 0.9 }, { lineHeight: NaN }, { letterSpacing: Infinity }, { letterSpacing: 0.3 }]) {
    assert.throws(() => readDesign({ ...draft, typography: { body } }));
  }
  assert.throws(() => readDesign({ ...draft, forms: [createBordersStudy(crypto.randomUUID(), "Borders", createBordersConfiguration())] }), /Size & Space system/);
  assert.throws(() => readDesign({ ...draft, typeface: selectTypeface("google-fonts:arvo"), typography: { body: { weight: 900 } } }), /typography/);
  assert.ok(!("typography" in readDesign({ ...draft, typography: undefined })));
  assert.ok(!("typography" in readDesign({ ...draft, typography: {} })));
  const selection = designSelectionReducer(createDesignSelection("alice"), { type: "typography", ownerId: "alice", bodyId: "inter", headingId: null, typography: saved.typography });
  assert.deepEqual(selection.typography, saved.typography);
  assert.deepEqual(designSelectionReducer(selection, { type: "reset", ownerId: "alice" }), createDesignSelection("alice"));
});

import { colorSpectrum } from "../src/nuance/domain/colorSpectrum";

test("color spectra preserve exact originals and generate deterministic ordered sRGB tones", () => {
  for (const hex of ["#FFFFFF", "#000000", "#808080", "#FF0000", "#00FF00", "#0000FF", "#FFFF00", "#F8E8D0", "#15262A"]) {
    const spectrum = colorSpectrum(hex);
    assert.equal(spectrum.original, hex);
    assert.deepEqual(colorSpectrum(hex), spectrum);
    assert.deepEqual(spectrum.shades.map(shade => shade.step), [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);
    assert.ok(spectrum.originalStep >= 300 && spectrum.originalStep <= 700);
    assert.equal(spectrum.shades.filter(shade => shade.original).length, 1);
    assert.equal(spectrum.shades.find(shade => shade.step === spectrum.originalStep)!.hex, hex);
    let previous = 1.00001;
    for (const shade of spectrum.shades) {
      assert.match(shade.hex, /^#[0-9A-F]{6}$/);
      const lab = hexToOklab(shade.hex);
      assert.ok(lab.l <= previous + 0.00001, `${hex}: ${shade.step} must not be lighter than the previous step`);
      previous = lab.l;
      if (["#FFFFFF", "#000000", "#808080"].includes(hex)) {
        assert.equal(shade.hex.slice(1, 3), shade.hex.slice(3, 5));
        assert.equal(shade.hex.slice(3, 5), shade.hex.slice(5, 7));
      }
    }
  }
  for (const [hex, step] of [["#F8E8D0", 300], ["#AAAAAA", 400], ["#808080", 500], ["#666666", 600], ["#15262A", 700]] as const) {
    assert.equal(colorSpectrum(hex).originalStep, step);
  }
  assert.equal(colorSpectrum("abc").original, "#AABBCC");
  assert.throws(() => colorSpectrum("not-a-color"), /HEX/);
  const composition = fixture(), before = JSON.stringify(composition);
  composition.colors.forEach(color => colorSpectrum(color.hex));
  assert.equal(JSON.stringify(composition), before, "shade generation never edits the saved palette or layout");
});

import { readDesignColorSettings, resolveDesignColor, designColorSettingsIssue, type DesignColorSettings } from "../src/nuance/domain/designColors";
import { COLOR_SPECTRUM_VERSION } from "../src/nuance/domain/colorSpectrum";
import { previewBorders } from "../src/nuance/domain/designPreview";

test("semantic color roles resolve exact spectrum references and preserve original palette data", () => {
  const palette = fixture(), before = JSON.stringify(palette), color = palette.colors[0];
  const settings: DesignColorSettings = { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {
    background: { colorId: color.id, step: 50 }, surface: { colorId: color.id, step: 100 },
    text: { fixed: "#000000" }, muted: { colorId: color.id, step: 800 },
    border: { colorId: color.id, step: 300 }, accent: { colorId: color.id, step: "original" }, onAccent: { fixed: "#FFFFFF" },
  } };
  const validated = readDesignColorSettings(settings, palette)!;
  assert.deepEqual(validated, settings);
  settings.roles.text = { fixed: "#FFFFFF" };
  assert.deepEqual(validated.roles.text, { fixed: "#000000" }, "validation snapshots independent role objects");
  const theme = previewColors(palette, validated), shades = colorSpectrum(color.hex).shades;
  assert.equal(theme.background, shades.find(shade => shade.step === 50)!.hex);
  assert.equal(theme.surface, shades.find(shade => shade.step === 100)!.hex);
  assert.equal(theme.ink, "#000000"); assert.equal(theme.accent, color.hex); assert.equal(theme.accentInk, "#FFFFFF");
  assert.equal(resolveDesignColor(validated.roles.muted, palette), shades.find(shade => shade.step === 800)!.hex);
  const borders = createBordersStudy(crypto.randomUUID(), "Accent borders", { ...createBordersConfiguration(), colorRole: "accent" });
  assert.equal(previewBorders(palette, undefined, borders, validated).color, theme.border, "design border override takes precedence over a Form color hint");
  assert.equal(JSON.stringify(palette), before);
  assert.equal(readDesignColorSettings({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {} }, palette), undefined);
  assert.equal(readDesignColorSettings(undefined, palette), undefined);
  for (const roles of [{ text: { colorId: "missing", step: 500 } }, { text: { colorId: color.id, step: 333 } }, { text: { fixed: "#123456" } }, { unknown: { fixed: "#FFFFFF" } }, { text: null }]) {
    assert.throws(() => readDesignColorSettings({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles }, palette));
  }
  assert.throws(() => readDesignColorSettings({ ...validated, spectrumVersion: "unknown" }, palette));
  assert.match(designColorSettingsIssue(validated, { ...palette, colors: [] }), /unavailable/);
});

test("semantic mappings commit atomically, survive saved snapshots and clear with palette or account changes", () => {
  const palette = fixture();
  const colorSettings: DesignColorSettings = { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: { background: { colorId: palette.colors[0].id, step: 100 }, text: { fixed: "#000000" } } };
  const initial = createDesignSelection("alice");
  const selection = designSelectionReducer(initial, { type: "colors", ownerId: "alice", id: palette.id, settings: colorSettings });
  assert.equal(selection.colorId, palette.id); assert.deepEqual(selection.colorSettings, colorSettings);
  assert.equal(initial.colorId, null);
  assert.ok(!designSelectionReducer(selection, { type: "color", ownerId: "alice", id: "another" }).colorSettings);
  assert.ok(!designSelectionReducer(selection, { type: "colors", ownerId: "alice", id: palette.id }).colorSettings, "reset returns all roles to Automatic");
  assert.deepEqual(designSelectionReducer(selection, { type: "reset", ownerId: "bob" }), createDesignSelection("bob"));
  const draft = { schemaVersion: 1, id: crypto.randomUUID(), name: "Color roles", template: "landing", color: palette, colorSettings,
    typeface: selectTypeface("google-fonts:inter"), forms: [createSizingStudy(crypto.randomUUID(), "Scale", createSizingConfiguration())] };
  const saved = readDesign(draft);
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-07T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes(`--preview-bg:${resolveDesignColor(colorSettings.roles.background, palette)}`));
  assert.match(markup, /--preview-ink:#000000/);
  const { colorSettings: _, ...legacy } = draft;
  assert.ok(!("colorSettings" in readDesign(legacy)));
  assert.throws(() => readDesign({ ...draft, colorSettings: { ...colorSettings, roles: { text: { colorId: "gone", step: 500 } } } }));
});


import { createNoBordersStudy, NO_BORDERS_ID } from "../src/nuance/domain/designDefaults";

test("No borders is a sizing-independent Design choice that survives snapshots and library sync", () => {
  const borders = createNoBordersStudy();
  assert.equal(borders.id, NO_BORDERS_ID);
  assert.deepEqual(formSizingIssues([borders]), []);
  const values = previewBorders(undefined, undefined, borders);
  for (const role of ["control", "card", "panel", "feature"] as const) assert.equal(values[role], 0);
  const libraries = { colors: [], typefaces: [], forms: [{ id: NO_BORDERS_ID, setting: "borders" as const }] };
  const selection = designSelectionReducer(createDesignSelection("alice"), { type: "form", ownerId: "alice", id: NO_BORDERS_ID, setting: "borders" });
  assert.equal(reconcileDesignSelection(selection, "alice", libraries).formIds.borders, NO_BORDERS_ID);
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Borderless", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [borders] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-07T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.match(markup, /--preview-border-card-width:0px/);
  assert.match(markup, /--preview-border-panel-width:0px/);
  assert.match(markup, /Borders: No borders/);
  borders.values.widths["border-size-02"] = "2px";
  assert.equal(createNoBordersStudy().values.widths["border-size-02"], "none", "built-in choices are fresh documents");
});

import { createInteractionConfiguration, readInteractionConfiguration, INTERACTION_CONTROLS } from "../src/nuance/domain/interactions";
import { createInteractionStudy, readFormStudy } from "../src/nuance/domain/formStudies";
import { previewInteractions } from "../src/nuance/domain/designPreview";

test("interaction studies validate independent behavior, need no sizing and retain saved snapshots", () => {
  const values = createInteractionConfiguration();
  const study = createInteractionStudy(crypto.randomUUID(), "Quiet states", values);
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(study))), study);
  assert.deepEqual(formSizingIssues([study]), []);
  assert.deepEqual(study.resolvedTokens, []);
  values.focusWidth = 6;
  assert.equal(study.values.focusWidth, 2);
  for (const control of INTERACTION_CONTROLS) {
    for (const invalid of [control.min - 1, control.max + 1, NaN, Infinity, 1.5, "2"]) {
      assert.throws(() => readInteractionConfiguration({ ...study.values, [control.key]: invalid }));
    }
  }
  assert.throws(() => readInteractionConfiguration({ ...study.values, extra: true }));
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "size-1", value: 1 }] }));
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "States", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [study] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-07T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes(`data-interaction-id="${study.id}"`));
  assert.match(markup, /--interaction-focus-width:2px/);
  assert.match(markup, /Interaction states: Quiet states/);
  assert.ok(!markup.includes('<button type="button" class="preview-button'), "saved thumbnail sample controls stay noninteractive");
});

test("interaction colors follow semantic overrides and automatic hover/pressed preserve foreground contrast", () => {
  const palette = fixture(), colors = previewColors(palette), states = previewInteractions(palette);
  assert.ok(previewContrast(states.hover, colors.accentInk) >= previewContrast(colors.accent, colors.accentInk));
  assert.ok(previewContrast(states.active, colors.accentInk) >= previewContrast(states.hover, colors.accentInk));
  assert.equal(states.disabledOpacity, 0.4);
  const settings = readDesignColorSettings({ spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {
    hover: { colorId: palette.colors[0].id, step: 200 }, active: { colorId: palette.colors[0].id, step: 800 }, focus: { fixed: "#000000" },
  } }, palette)!;
  const mapped = previewInteractions(palette, settings, { ...createInteractionConfiguration(), focusWidth: 4, focusOffset: 3, disabledOpacity: 20 });
  assert.equal(mapped.hover, resolveDesignColor(settings.roles.hover, palette));
  assert.equal(mapped.active, resolveDesignColor(settings.roles.active, palette));
  assert.equal(mapped.focus, "#000000"); assert.equal(mapped.focusWidth, 4); assert.equal(mapped.focusOffset, 3); assert.equal(mapped.disabledOpacity, 0.2);
});


import { buttonOptions, createButtonsConfiguration, readButtonsConfiguration, resolveButtons } from "../src/nuance/domain/buttons";
import { createButtonsStudy } from "../src/nuance/domain/formStudies";
import { StudyButton, StudyButtonProvider } from "../src/nuance/components/form/StudyButton";

test("button families own validated state settings while legacy designs keep their saved behavior", () => {
  const defaults = createInteractionConfiguration();
  const legacy = createInteractionStudy(crypto.randomUUID(), "Legacy", { ...defaults, focusWidth: 6, disabledOpacity: 20 });
  const values = { ...createButtonsConfiguration(), states: { ...defaults, focusWidth: 4, focusOffset: 3, disabledOpacity: 30, hoverStrength: 20 } };
  const buttons = createButtonsStudy(crypto.randomUUID(), "Custom states", values);
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(buttons))), buttons);
  assert.deepEqual(buttonReferences(buttons.values).states, values.states);
  const system = resolveDesignSystem({ buttons, interactions: legacy });
  assert.equal(system.interactions.focusWidth, 4);
  assert.equal(system.interactions.focusOffset, 3);
  assert.equal(system.interactions.disabledOpacity, 0.3);
  assert.equal(system.behavior.hoverStrength, 20);
  assert.equal(resolveDesignSystem({ buttons: { values: createButtonsConfiguration() }, interactions: legacy }).interactions.focusWidth, 6);
  assert.equal(resolveDesignSystem({ buttons: { values: createButtonsConfiguration() } }).interactions.focusWidth, 2);
  assert.deepEqual(readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Custom", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [buttons, legacy] }).forms, [buttons, legacy]);
  for (const states of [null, {}, { ...defaults, focusWidth: 0 }, { ...defaults, disabledOpacity: 99 }, { ...defaults, hoverStrength: 1.5 }])
    assert.throws(() => readButtonsConfiguration({ ...values, states }));
  values.states.focusWidth = 8;
  assert.equal(buttons.values.states!.focusWidth, 4, "saved families own a copy of their states");
});

test("guided button choices survive saving, metric edits and legacy reference expansion", () => {
  const values = createButtonsConfiguration();
  values.options = { sizes: ["medium"], variants: ["primary", "ghost"], icons: ["none", "trailing"] };
  const study = createButtonsStudy(crypto.randomUUID(), "One size", values);
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(study))), study);
  const expanded = buttonReferences({ ...study.values, spacing: true });
  assert.deepEqual(expanded.options, values.options);
  expanded.sizes.medium.height = "48px";
  assert.deepEqual(readButtonsConfiguration(expanded).options, values.options);
  assert.notEqual(expanded.options, study.values.options, "editing owns a separate snapshot");
  assert.equal(buttonOptions(createButtonsConfiguration()).sizes.length, 3, "legacy families keep all sizes");
  const unusedReference = structuredClone(study.values);
  unusedReference.sizes.large.height = "size-12";
  assert.deepEqual(resolveButtons(unusedReference, []).missing, [], "unused sizes do not require extra tokens");
  assert.equal(resolveButtons(unusedReference, []).values!.large.height, 44, "unsupported preview sizes use the medium button");
  unusedReference.options!.sizes.push("large");
  assert.deepEqual(resolveButtons(unusedReference, []).missing, ["size-12"]);
  const fallback = renderToStaticMarkup(createElement(StudyButtonProvider, { buttons: study,
    children: createElement(StudyButton, { variant: "outline", children: "Continue" }) }));
  assert.match(fallback, /study-button--primary/);
  assert.doesNotMatch(fallback, /study-button--outline/);
  for (const options of [
    { ...values.options, sizes: [] }, { ...values.options, sizes: ["small"] },
    { ...values.options, sizes: ["medium", "medium"] }, { ...values.options, sizes: ["huge"] },
    { ...values.options, variants: ["ghost"] }, { ...values.options, icons: ["trailing"] },
    { ...values.options, icons: ["none", "invalid"] }, { ...values.options, extra: true },
  ]) assert.throws(() => readButtonsConfiguration({ ...values, options }));
});

test("button families preserve independent sizes, exact sizing references and saved design snapshots", () => {
  const values = createButtonsConfiguration();
  const study = createButtonsStudy(crypto.randomUUID(), "Studio buttons", values);
  values.sizes.small.paddingX = "24px";
  assert.equal(study.values.sizes.small.paddingX, "12px", "saved documents own a deep snapshot");
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(study))), study);
  assert.deepEqual(formSizingIssues([study]), []);
  assert.equal(resolveButtons(study.values, []).values!.large.height, 52);
  for (const invalid of ["-1px", "1.5px", "5000px", "size-13", "var(--size)", null]) {
    assert.throws(() => readButtonsConfiguration({ sizes: { ...study.values.sizes, medium: { ...study.values.sizes.medium, paddingX: invalid } } }));
  }
  assert.throws(() => readButtonsConfiguration({ ...study.values, extra: true }));
  assert.throws(() => readFormStudy({ ...study, resolvedTokens: [{ name: "size-1", value: 1 }] }));
  const mapped = structuredClone(study.values);
  mapped.sizes.medium.paddingX = "size-2";
  mapped.sizes.large.fontSize = "size-0";
  assert.deepEqual(resolveButtons(mapped, [{ name: "size-2", value: 128 }, { name: "size-0", value: 0 }]).missing, ["size-0"]);
  mapped.sizes.large.fontSize = "16px";
  const aliases = createButtonsStudy(crypto.randomUUID(), "Mapped", mapped);
  assert.equal(formSizingIssues([aliases]).length, 1);
  const scale = createSizingStudy(crypto.randomUUID(), "Scale", createSizingConfiguration());
  assert.deepEqual(formSizingIssues([aliases, scale]), []);
  assert.equal(resolveButtons(mapped, scale.resolvedTokens).values!.medium.paddingX, scale.resolvedTokens[2].value);
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Buttons", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [study] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-07T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes(`data-buttons-id="${study.id}"`));
  assert.match(markup, /--button-padding-x:16px/);
  assert.match(markup, /study-button--primary/);
  assert.match(markup, /study-button--secondary/);
  assert.match(markup, /study-button--outline/);
  assert.match(markup, /study-button--ghost/);
  assert.match(markup, /Buttons: Studio buttons/);
  assert.ok(!markup.includes('<button type="button" class="study-button'), "thumbnail controls remain noninteractive");
});

test("loading buttons preserve accessible names and outline respects No borders", () => {
  const content = createElement(StudyButton, { variant: "outline", label: "Add item", iconOnly: true, children: "+" });
  const markup = renderToStaticMarkup(createElement(StudyButtonProvider, { loading: true, borders: createNoBordersStudy(), children: content }));
  assert.match(markup, /disabled=""/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /aria-label="Add item"/);
  assert.match(markup, /--button-border-width:0px/);
});

test("buttons inherit spacing roles dynamically, preserve manual families and retain linked design snapshots", () => {
  const scale = createSizingStudy(crypto.randomUUID(), "Scale", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Rhythm", createSpacingConfiguration());
  const linked = createButtonsStudy(crypto.randomUUID(), "Linked buttons", { ...createButtonsConfiguration(), spacing: true });
  const resolved = resolveButtons(linked.values, scale.resolvedTokens, spacing.values);
  assert.deepEqual(resolved.missing, []);
  assert.equal(resolved.values!.medium.paddingX, scale.resolvedTokens.find(token => token.name === spacing.values["padding-card"])!.value);
  assert.equal(resolved.values!.medium.gap, scale.resolvedTokens.find(token => token.name === spacing.values["gap-size-01"])!.value);
  assert.equal(resolved.values!.small.height, 36, "height stays independent of spacing");
  assert.equal(formSizingIssues([linked, scale]).length, 1, "linked buttons require a spacing scheme");
  assert.deepEqual(formSizingIssues([linked, scale, spacing]), []);
  const changedSpacing = { ...spacing.values, "padding-card": "size-6" };
  assert.equal(resolveButtons(linked.values, scale.resolvedTokens, changedSpacing).values!.medium.paddingX, scale.resolvedTokens[6].value);
  assert.equal(resolveButtons(createButtonsConfiguration(), scale.resolvedTokens, spacing.values).values!.medium.paddingX, 16, "legacy manual settings remain manual");
  const largeOverride = createButtonsConfiguration();
  largeOverride.sizes.large.paddingX = "4096px";
  assert.equal(resolveButtons(readButtonsConfiguration(largeOverride), []).values!.large.paddingX, 4096, "manual overrides retain the full supported sizing range");
  assert.throws(() => readButtonsConfiguration({ ...linked.values, spacing: false }));
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Spacing buttons", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [linked, scale, spacing] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-07T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes(`--button-padding-x:${resolved.values!.medium.paddingX}px`));
});

import { createSizeSpaceStudy, spacingForSizing } from "../src/nuance/domain/formStudies";

test("Size & Space owns and validates its scale and mappings in one snapshot", () => {
  const sizing = createSizingConfiguration(), spacing = createSpacingConfiguration();
  const system = createSizeSpaceStudy(crypto.randomUUID(), "Unified rhythm", sizing, spacing);
  assert.equal(system.generatorVersion, "size-space-v1");
  assert.equal(system.setting, "sizing", "reuse the existing private quota and identity");
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(system))), system);
  spacing["padding-card"] = "size-1";
  sizing.points[0] = 0;
  assert.equal(system.values.spacing!["padding-card"], "size-4");
  assert.equal(system.values.points[0], 0.0625);
  assert.throws(() => readFormStudy({ ...system, values: { ...system.values, spacing: undefined } }));
  assert.throws(() => createSizeSpaceStudy(crypto.randomUUID(), "Missing step", createSizingConfiguration(), { ...createSpacingConfiguration(), "padding-card": "size-12" }));
  const expected = system.resolvedTokens[4].value;
  assert.equal(previewSizing(system).padding, expected);
  const buttons = createButtonsStudy(crypto.randomUUID(), "Linked", { ...createButtonsConfiguration(), spacing: true });
  const radii = createRadiiStudy(crypto.randomUUID(), "Corners", createRadiiConfiguration());
  const borders = createBordersStudy(crypto.randomUUID(), "Edges", createBordersConfiguration());
  assert.deepEqual(formSizingIssues([system, buttons, radii, borders]), []);
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Unified", template: "landing", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), typography: { body: { sizeToken: "size-3" } }, forms: [system, buttons, radii, borders] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  assert.equal(saved.forms.filter(form => form.setting === "spacing").length, 0);
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-10T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes(`--preview-padding:${expected}px`));
  assert.ok(markup.includes(`--button-padding-x:${expected}px`));
  assert.ok(markup.includes('Size &amp; Space: Unified rhythm'));
});

test("legacy sizing and spacing snapshots preserve their exact spacing until a combined system replaces them", () => {
  const sizing = createSizingStudy(crypto.randomUUID(), "Old scale", createSizingConfiguration());
  const spacing = createSpacingStudy(crypto.randomUUID(), "Old gaps", { ...createSpacingConfiguration(), "padding-card": "size-6" });
  const old = { schemaVersion: 1, id: crypto.randomUUID(), name: "Legacy", template: "dashboard", color: fixture(),
    typeface: selectTypeface("google-fonts:inter"), forms: [sizing, spacing] };
  const saved = readDesign(old);
  assert.deepEqual(saved.forms, old.forms);
  assert.equal(spacingForSizing(sizing, spacing), spacing);
  assert.equal(previewSizing(sizing, spacing).padding, sizing.resolvedTokens[6].value);
  const system = createSizeSpaceStudy(sizing.id, sizing.name, sizing.values, createSpacingConfiguration());
  assert.equal(previewSizing(system, spacing).padding, sizing.resolvedTokens[4].value, "combined assignments supersede old standalone mappings");
  const selection = designSelectionReducer({ ...createDesignSelection("alice"), formIds: { sizing: sizing.id, spacing: spacing.id, borders: "edges" } },
    { type: "form", ownerId: "alice", setting: "sizing", id: system.id });
  assert.deepEqual(selection.formIds, { sizing: system.id, borders: "edges" });
});

import { spacingWithinSteps } from "../src/nuance/domain/spacing";

test("the simple Size & Space editor retains valid assignments and fits removed references to the remaining scale", () => {
  const spacing = { ...createSpacingConfiguration(), "padding-card": "size-12" };
  assert.deepEqual(spacingWithinSteps(spacing, 12), spacing);
  const fitted = spacingWithinSteps(spacing, 6);
  assert.equal(fitted["padding-card"], "size-6");
  assert.equal(fitted["gap-size-01"], spacing["gap-size-01"]);
  assert.equal(spacing["padding-card"], "size-12", "the saved source remains untouched");
  assert.doesNotThrow(() => createSizeSpaceStudy(crypto.randomUUID(), "Six steps", { ...createSizingConfiguration(), steps: 6 }, fitted));
});

import { buttonReferences, tokenButtonConfiguration } from "../src/nuance/domain/buttons";

test("button fields use tokens first and independently override pixels without detaching other spacing references", () => {
  const sizing = createSizeSpaceStudy(crypto.randomUUID(), "Scale", createSizingConfiguration(), createSpacingConfiguration());
  const family = tokenButtonConfiguration(createButtonsConfiguration(), sizing.resolvedTokens);
  assert.match(family.sizes.medium.height, /^size-/);
  assert.match(family.sizes.medium.fontSize, /^size-/);
  assert.equal(family.sizes.medium.paddingX, "padding-card");
  assert.equal(family.sizes.medium.gap, "gap-size-01");
  const legacy = { ...createButtonsConfiguration(), spacing: true as const };
  const independent = buttonReferences(legacy);
  const before = resolveButtons(legacy, sizing.resolvedTokens, sizing.values.spacing).values!;
  assert.deepEqual(resolveButtons(independent, sizing.resolvedTokens, sizing.values.spacing).values, before);
  independent.sizes.medium.paddingX = "23px";
  const otherSpacing = { ...sizing.values.spacing!, "gap-size-01": "size-2", "padding-card": "size-6" };
  const resolved = resolveButtons(independent, sizing.resolvedTokens, otherSpacing).values!;
  assert.equal(resolved.medium.paddingX, 23);
  assert.equal(resolved.medium.gap, sizing.resolvedTokens[2].value);
  assert.equal(resolved.small.paddingX, before.small.paddingX);
  const study = createButtonsStudy(crypto.randomUUID(), "Independent overrides", independent);
  assert.deepEqual(readFormStudy(JSON.parse(JSON.stringify(study))), study);
  assert.equal(formSizingIssues([study]).length, 1, "remaining spacing references still need Size & Space");
  assert.deepEqual(formSizingIssues([study, sizing]), []);
  const legacyStudy = { ...createButtonsStudy(crypto.randomUUID(), "Legacy", legacy), generatorVersion: "buttons-v1" };
  assert.deepEqual(readFormStudy(legacyStudy), legacyStudy, "old family links and pixel values remain intact");
  const invalid = structuredClone(family);
  invalid.sizes.medium.fontSize = "padding-card";
  assert.throws(() => readButtonsConfiguration(invalid), "spacing roles belong only to padding and gaps");
});

import { resolveDesignSystem } from "../src/nuance/domain/designSystem";

test("the resolved design system scopes button colors and states by semantic action role", () => {
  const palette = fixture();
  const settings = { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: {
    accent: { colorId: palette.colors[0].id, step: "original" as const }, onAccent: { fixed: "#FFFFFF" as const },
    secondary: { colorId: palette.colors[1].id, step: 200 }, onSecondary: { fixed: "#000000" as const },
    actionText: { fixed: "#FFFFFF" as const }, hover: { fixed: "#000000" as const }, secondaryActive: { colorId: palette.colors[1].id, step: 400 },
  } };
  const before = JSON.stringify({ palette, settings });
  const system = resolveDesignSystem({ composition: palette, colorSettings: settings });
  assert.equal(system.variants.primary.background, palette.colors[0].hex);
  assert.equal(system.variants.primary.foreground, "#FFFFFF");
  assert.equal(system.variants.ghost.foreground, "#FFFFFF");
  assert.equal(system.colors.ink, previewColors(palette).ink, "action text does not recolor the page text");
  assert.equal(system.variants.primary.hover, "#000000");
  assert.notEqual(system.variants.secondary.hover, system.variants.primary.hover, "primary hover never repaints secondary actions");
  assert.notEqual(system.variants.ghost.hover, system.variants.primary.hover, "ghost states follow their own container and foreground");
  assert.equal(system.variants.secondary.foreground, "#000000");
  assert.equal(system.variants.secondary.active, resolveDesignColor(settings.roles.secondaryActive, palette));
  assert.equal(JSON.stringify({ palette, settings }), before);
  const defaults = resolveDesignSystem({ composition: palette });
  assert.equal(defaults.variants.secondary.background, defaults.colors.surface, "existing designs keep their default secondary fill");
  assert.equal(defaults.variants.secondary.foreground, defaults.colors.ink);
  assert.equal(defaults.variants.outline.borderWidth, 1);
  assert.equal(resolveDesignSystem({ borders: createNoBordersStudy() }).variants.outline.borderWidth, 0);
});

test("semantic action colors persist in design snapshots shared by thumbnails and inspectable button output", () => {
  const system = createSizeSpaceStudy(crypto.randomUUID(), "System", createSizingConfiguration(), createSpacingConfiguration());
  const buttons = createButtonsStudy(crypto.randomUUID(), "Actions", tokenButtonConfiguration(createButtonsConfiguration(), system.resolvedTokens));
  const palette = fixture();
  const settings = { spectrumVersion: COLOR_SPECTRUM_VERSION, roles: { secondary: { fixed: "#FFFFFF" as const }, onSecondary: { fixed: "#000000" as const }, secondaryHover: { colorId: palette.colors[0].id, step: 100 } } };
  const saved = readDesign({ schemaVersion: 1, id: crypto.randomUUID(), name: "Studio", template: "landing", color: palette, typeface: selectTypeface("google-fonts:inter"), colorSettings: settings, forms: [system, buttons] });
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(saved))), saved);
  const resolved = resolveDesignSystem({ composition: palette, colorSettings: saved.colorSettings, sizing: system, buttons });
  const markup = renderToStaticMarkup(createElement(SavedDesignCard, { item: { document: saved, updatedAt: "2026-12-10T12:00:00Z" }, active: false, busy: false, onOpen: noop, onDelete: noop }));
  assert.ok(markup.includes("--button-bg:#FFFFFF"));
  assert.ok(markup.includes(`--button-hover:${resolved.variants.secondary.hover}`));
  assert.ok(!markup.includes('data-inspectable="true"'), "saved thumbnail actions remain noninteractive");
  const inspecting = renderToStaticMarkup(createElement(StudyButtonProvider, { system: resolved, onInspect: noop, inspectedVariant: "secondary", children: createElement(StudyButton, { variant: "secondary", disabled: true, children: "Continue" }) }));
  assert.match(inspecting, /role="button"/);
  assert.match(inspecting, /aria-label="Inspect secondary button"/);
  assert.match(inspecting, /data-disabled="true"/);
  assert.match(inspecting, /data-selected="true"/);
  assert.ok(!inspecting.includes('disabled=""'), "disabled appearance can still be selected for inspection");
});
