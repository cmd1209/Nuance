// Run with NUANCE_ALIAS_TOOL=radii or borders to exercise either tool through the same shared workflow.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-semantic-colors-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/colorSpectrum';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-semantic-colors-review';
await mkdir(artifacts, { recursive: true });
const env = await readFile('.env.local', 'utf8');
const project = new URL(env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)[1]).hostname.split('.')[0];
const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'sizing@example.com', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Sizing Test' }, identities: [], created_at: new Date().toISOString() };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.test`;
const browser = await chromium.launch({ executablePath: process.env.NUANCE_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const composition = domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[0]));
let palettes = [composition, domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[1]))];
let fonts = [];
let designs = [];
let library = [], colorWrites = 0, typeWrites = 0, failSave = false;
await page.addInitScript(({ project, token, user }) => {
  if (!localStorage.getItem('sizing-test-signed-out')) localStorage.setItem(`sb-${project}-auth-token`, JSON.stringify({ access_token: token, refresh_token: 'test', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }));
}, { project, token, user });
await context.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url());
  if (url.origin === new URL(base).origin) return route.continue();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const reply = (data, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(data) });
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  if (url.pathname.endsWith('/user')) return reply(user);
  if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204, headers });
  if (url.pathname.endsWith('/profiles')) return reply([{ id: user.id, display_name: 'Sizing Test' }]);
  if (url.pathname.endsWith('/compositions')) { if (request.method() !== 'GET') colorWrites++; return reply(palettes.map(document => ({ id: document.id, document, updated_at: new Date().toISOString() }))); }
  if (url.pathname.endsWith('/typeface_favorites')) {
    if (request.method() === 'DELETE') {
      typeWrites++;
      fonts = fonts.filter(row => row.font_id !== url.searchParams.get('font_id')?.slice(3));
      return reply(null);
    }
    return reply(fonts);
  }
  if (url.pathname.endsWith('/form_studies')) {
    if (request.method() === 'GET') return reply(library);
    if (failSave) { failSave = false; return reply({ message: 'Temporary Form save failure' }, 500); }
    const id = url.searchParams.get('id')?.slice(3);
    assert.equal(request.headers().authorization, `Bearer ${token}`);
    if (request.method() === 'DELETE') { library = library.filter(row => row.id !== id); return reply({}); }
    const body = request.postDataJSON();
    if (request.method() === 'POST') {
      assert.equal(body.owner_id, user.id);
      if (library.filter(item => item.setting === body.setting).length >= 2) return reply({ message: 'Both slots are in use.' }, 400);
      const row = { ...body, updated_at: new Date().toISOString() }; library.unshift(row); return reply(row);
    }
    assert.equal(request.method(), 'PATCH');
    const row = library.find(row => row.id === id);
    assert.ok(row, 'updates target an existing record');
    row.document = body.document; row.updated_at = new Date().toISOString(); return reply(row);
  }
  if (url.pathname.endsWith('/designs')) {
    if (request.method() === 'GET') return reply(designs);
    const body = request.postDataJSON();
    const row = { id: body.id || url.searchParams.get('id')?.slice(3), document: body.document, updated_at: new Date().toISOString() };
    designs = [row]; return reply(row);
  }
  return reply({ statusCode: '404', message: 'Not found' }, 404);
});
const nav = page.getByRole('navigation', { name: 'Design exploration' });
const surface = page.locator('.designs-preview-panel .design-preview-surface');
const typeTile = page.locator('.designs-ingredients').getByRole('button', { name: 'Typeface', exact: true });
const picker = page.locator('.design-type-dialog');
const bodyFont = domain.typefaceById('google-fonts:manrope'), headFont = domain.typefaceById('google-fonts:arvo'), altFont = domain.typefaceById('google-fonts:inter');
fonts = [bodyFont, headFont, altFont].map(font => ({ font_id: font.id, source: font.source, registry_version: domain.TYPEFACE_REGISTRY_VERSION, font_weight: 400, updated_at: new Date().toISOString() }));
const study = domain.createSizingStudy(crypto.randomUUID(), 'Base sizing', domain.createSizingConfiguration());
library = [{ id: study.id, setting: 'sizing', document: study, updated_at: new Date().toISOString() }];
page.on('dialog', dialog => dialog.accept());
async function choose(label, index = 0) {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.locator('.design-ingredient-dialog [data-ingredient-option]').nth(index).click();
}
async function pair(head, body) {
  await typeTile.click();
  await picker.getByLabel('Pair typefaces', { exact: true }).check();
  await picker.getByRole('button', { name: head.family, exact: true }).click();
  if (body) {
    await picker.getByRole('button', { name: /^Body & UI/ }).click();
    await picker.getByRole('button', { name: body.family, exact: true }).click();
  }
}
async function apply() {
  await picker.getByRole('button', { name: 'Apply', exact: true }).click();
  await picker.waitFor({ state: 'detached' });
}
async function assertFonts(body, heading, bodyWeight = 400, headingWeight = 400) {
  assert.equal(await surface.getAttribute('data-body-font-id'), body.id);
  assert.equal(await surface.getAttribute('data-heading-font-id'), heading.id);
  await page.waitForFunction(() => document.querySelector('.designs-preview-panel .design-preview-surface').dataset.fontStatus === 'loaded');
  const styles = await surface.evaluate(n => {
    const heading = n.querySelector('[data-template]') ?? n;
    const visible = [...n.querySelectorAll('[role=tabpanel]')].find(panel => !panel.hidden);
    const sample = visible ?? heading;
    const title = getComputedStyle(sample.querySelector('h2'));
    const body = getComputedStyle(sample.querySelector('.preview-button'));
    return { heading: title.fontFamily, headingWeight: Number(title.fontWeight), body: body.fontFamily, bodyWeight: Number(body.fontWeight) };
  });
  assert.ok(styles.heading.includes(heading.loading.family));
  assert.ok(styles.body.includes(body.loading.family));
  assert.equal(styles.headingWeight, headingWeight); assert.equal(styles.bodyWeight, bodyWeight);
}
try {
  await page.goto(base);
  await page.waitForFunction(() => !document.querySelector('[aria-label="View Design"]').disabled);
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  const colorTile = page.getByRole('button', { name: 'Color palette', exact: true });
  const dialog = page.locator('.design-color-dialog');
  const value = (colorId, step) => JSON.stringify({ colorId, step });
  const style = key => surface.evaluate((n, key) => n.style.getPropertyValue(key), key);
  async function mapRole(role, raw) {
    await dialog.getByRole('button', { name: role, exact: true }).click();
    const picker = dialog.getByRole('group', { name: `${role} color options`, exact: true });
    if (!raw) await picker.getByRole('button', { name: 'Automatic', exact: true }).click();
    else {
      const ref = JSON.parse(raw);
      if (ref.fixed) await picker.getByRole('button', { name: ref.fixed === '#FFFFFF' ? 'White' : 'Black', exact: true }).click();
      else {
        await picker.locator(`[data-color-id="${ref.colorId}"]`).click();
        await picker.locator(ref.step === 'original' ? '[data-original="true"]' : `[data-step="${ref.step}"]`).click();
      }
    }
    assert.equal(await dialog.locator('.design-color-picker').count(), 0, 'Choosing a shade collapses its picker');
    assert.equal(await dialog.getByRole('button', { name: role, exact: true }).evaluate(n => n === document.activeElement), true, 'Focus returns to the role');
  }
  const initialBackground = await style('--preview-bg');
  await colorTile.click();
  assert.equal(await dialog.getByRole('group', { name: 'Saved palettes', exact: true }).locator('button').count(), palettes.length);
  await page.screenshot({path: `${artifacts}/palette-grid-initial.png`});
  await dialog.locator(`[data-palette-option="${composition.id}"]`).focus();
  await page.keyboard.press('Enter');
  assert.equal(await dialog.locator('[data-palette-option][aria-pressed="true"]').count(), 1);
  const color = composition.colors[0];
  const background = domain.colorSpectrum(color.hex).shades.find(shade => shade.step === 100).hex;
  await mapRole('Background', value(color.id, 100));
  await dialog.locator(`[data-palette-option="${composition.id}"]`).click();
  assert.match(await dialog.getByRole('button', { name: 'Background', exact: true }).getAttribute('title'), / · 100 · /, 'Clicking the selected palette preserves draft mappings');
  await mapRole('Surface', value(color.id, 200));
  await mapRole('Text', JSON.stringify({ fixed: '#000000' }));
  await mapRole('Accent', value(color.id, 'original'));
  assert.equal(await style('--preview-bg'), initialBackground, 'Palette and mappings remain drafts until Apply');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await colorTile.getAttribute('data-selected'), 'false');
  await colorTile.click();
  assert.equal(await dialog.locator('[data-palette-option][aria-pressed="true"]').count(), 0);
  await dialog.locator(`[data-palette-option=\"${composition.id}\"]`).click();
  await mapRole('Background', value(color.id, 100));
  await mapRole('Surface', value(color.id, 200));
  await mapRole('Text', JSON.stringify({ fixed: '#000000' }));
  await mapRole('Accent', value(color.id, 'original'));
  await mapRole('Border', value(color.id, 300));
  await mapRole('Text on accent', JSON.stringify({ fixed: '#FFFFFF' }));
  assert.equal(await dialog.getByRole('combobox').count(), 0, 'Palette and role choices are visual controls');
  await dialog.getByRole('button', { name: 'Background', exact: true }).click();
  await dialog.getByRole('button', { name: 'Surface', exact: true }).click();
  assert.equal(await dialog.locator('.design-color-picker').count(), 1, 'Only one role picker opens at a time');
  for (const width of [1280, 500, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await dialog.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height, overflow: n.scrollWidth > n.clientWidth, width: innerWidth, screen: innerHeight }; });
    assert.ok(geometry.x >= 0 && geometry.right <= geometry.width && geometry.height <= geometry.screen && !geometry.overflow);
    const targets = await dialog.locator('.design-color-picker__tone').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return [r.width, r.height]; }));
    assert.ok(targets.every(([w, h]) => w >= 44 && h >= 44), `${width}: shade targets stay accessible`);
    await dialog.locator('.design-color-picker').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${artifacts}/color-mapping-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await dialog.press('Escape');
  assert.equal(await dialog.isVisible(), true, 'Escape closes an inline picker before the modal');
  assert.equal(await dialog.locator('.design-color-picker').count(), 0);
  await dialog.getByRole('button', { name: 'Background', exact: true }).press('Enter');
  const keyboardPicker = dialog.getByRole('group', { name: 'Background color options', exact: true });
  await keyboardPicker.locator('.design-color-picker__tone').first().focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await keyboardPicker.locator('.design-color-picker__tone:focus').getAttribute('data-step'), '100');
  await page.keyboard.press('End');
  assert.equal(await keyboardPicker.locator('.design-color-picker__tone:focus').getAttribute('data-step'), '950');
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(), true);
  assert.equal(await dialog.locator('.design-color-picker').count(), 0);
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  assert.equal(await style('--preview-bg'), background);
  assert.equal(await style('--preview-ink'), '#000000');
  assert.equal(await style('--preview-accent'), color.hex);
  const borderColor = await style('--preview-border');
  for (const template of ['Dashboard', 'Landing page']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    assert.equal(await style('--preview-bg'), background);
    assert.equal(await style('--preview-border'), borderColor);
  }
  await colorTile.click();
  await dialog.locator(`[data-palette-option=\"${palettes[1].id}\"]`).click();
  assert.match(await dialog.getByRole('button', { name: 'Background', exact: true }).getAttribute('title'), /^Automatic/, 'Changing palette resets draft references');
  await dialog.press('Escape');
  assert.equal(await style('--preview-bg'), background);
  await colorTile.click();
  await mapRole('Background', JSON.stringify({ fixed: '#FFFFFF' }));
  await mapRole('Text', JSON.stringify({ fixed: '#FFFFFF' }));
  await dialog.getByText(/Low text contrast/).waitFor();
  await dialog.getByRole('button', { name: 'Reset mappings', exact: true }).click();
  assert.match(await dialog.getByRole('button', { name: 'Background', exact: true }).getAttribute('title'), /^Automatic/);
  await dialog.press('Escape');
  await choose('Typeface'); await choose('Size & Space configuration');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const save = page.getByRole('dialog', { name: 'Save design', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Semantic colors');
  await save.getByRole('button', { name: 'Save design', exact: true }).click();
  await save.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.colorSettings.roles.background.step, 100);
  assert.equal(designs[0].document.colorSettings.roles.text.fixed, '#000000');
  const savedDocument = structuredClone(designs[0].document);
  palettes = []; fonts = []; library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const thumbnail = page.locator('.saved-design-card .design-preview-surface');
  assert.equal(await thumbnail.evaluate(n => n.style.getPropertyValue('--preview-bg')), background);
  await page.getByRole('button', { name: 'Edit Semantic colors', exact: true }).click();
  assert.equal(await style('--preview-bg'), background);
  await colorTile.click();
  assert.match(await dialog.getByRole('button', { name: 'Background', exact: true }).getAttribute('title'), / · 100 · /);
  await dialog.getByRole('button', { name: 'Reset mappings', exact: true }).click();
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  assert.notEqual(await style('--preview-bg'), background);
  delete savedDocument.colorSettings;
  designs[0].document = savedDocument;
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Semantic colors', exact: true }).click();
  await colorTile.click();
  assert.match(await dialog.getByRole('button', { name: 'Background', exact: true }).getAttribute('title'), /^Automatic/);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0); assert.deepEqual(errors, []);
  console.log(`Semantic color mapping passed: palette-first drafts, Apply/Cancel/Escape, role resolution, contrast feedback, both templates, phone layouts, saved snapshots, reset and legacy designs. Artifacts: ${artifacts}`);
} catch (failure) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw failure; }
finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
