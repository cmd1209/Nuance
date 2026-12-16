// Interaction-state checks use synthetic account data and intercepted external requests.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-buttons-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/buttons'; export * from './src/nuance/domain/spacing'; export * from './src/nuance/domain/radii'; export * from './src/nuance/domain/borders'; export * from './src/nuance/domain/designs'; export * from './src/nuance/domain/colorSpectrum';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-button-states-review';
await mkdir(artifacts, { recursive: true });
const env = await readFile('.env.local', 'utf8');
const project = new URL(env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)[1]).hostname.split('.')[0];
const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'sizing@example.com', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Sizing Test' }, identities: [], created_at: new Date().toISOString() };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.test`;
const browser = await chromium.launch({ timeout: 30000, executablePath: process.env.NUANCE_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const composition = domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[0]));
const font = domain.TYPEFACES[0];
let designs = [];
const sizingStudy = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Size & Space', domain.createSizingConfiguration(), domain.createSpacingConfiguration());
const larger = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Larger scale', { ...domain.createSizingConfiguration(), maxSize: 256 }, domain.createSpacingConfiguration());
const spacingStudy = domain.createSpacingStudy(crypto.randomUUID(), 'Rhythm', domain.createSpacingConfiguration());
const looseSpacing = domain.createSpacingStudy(crypto.randomUUID(), 'Loose rhythm', { ...domain.createSpacingConfiguration(), 'padding-card': 'size-6' });
const interactionStudy = domain.createInteractionStudy(crypto.randomUUID(), 'Quiet states', { ...domain.createInteractionConfiguration(), focusWidth: 4, disabledOpacity: 25 });
let library = [sizingStudy, larger, interactionStudy, spacingStudy, looseSpacing].map(document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() })), colorWrites = 0, typeWrites = 0, failSave = false;
const legacySpacingBefore = JSON.stringify(library.filter(row => row.setting === 'spacing'));
const legacyDocument = domain.readDesign({schemaVersion:1,id:crypto.randomUUID(),name:'Legacy design',template:'landing',color:composition,
  typeface:domain.selectTypeface(font.id),forms:[sizingStudy,looseSpacing]});
designs = [{id:legacyDocument.id,document:legacyDocument,updated_at:new Date().toISOString()}];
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
  if (url.pathname.endsWith('/compositions')) { if (request.method() !== 'GET') colorWrites++; return reply([{ id: composition.id, document: composition, updated_at: new Date().toISOString() }]); }
  if (url.pathname.endsWith('/typeface_favorites')) { if (request.method() !== 'GET') typeWrites++; return reply([{ font_id: font.id, source: font.source, registry_version: domain.TYPEFACE_REGISTRY_VERSION, updated_at: new Date().toISOString() }]); }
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
    const row = { ...body, updated_at: new Date().toISOString() };
    designs = [row]; return reply(row);
  }
  return reply({ statusCode: '404', message: 'Not found' }, 404);
});

const click = name => page.getByRole('button', { name, exact: true }).click();
const sample = page.getByRole('region', { name: 'Button sample', exact: true });
const measure = property => sample.getByRole('button').evaluate((node, property) => getComputedStyle(node)[property], property);
async function openAdvanced() {
  await page.locator('.buttons-editor__advanced > summary').click();
  await page.locator('.buttons-editor__states > summary').click();
}
async function setRange(name, value, minimum) {
  const slider = page.getByRole('slider', { name, exact: true });
  await slider.press('Home');
  for (let index = minimum; index < value; index++) await slider.press('ArrowRight');
}
async function choose(label) {
  await click(label);
  if (await page.locator('#form-edit-panel').isVisible()) {
    await page.getByRole('navigation', { name: 'Design exploration' }).getByRole('button', { name: 'Design', exact: true }).click();
    return;
  }
  const picker = page.locator('.design-ingredient-dialog');
  if (label === 'Color palette') { await picker.locator('[data-palette-option]').first().click(); await picker.getByRole('button', { name: 'Apply', exact: true }).click(); }
  else await picker.locator('[data-ingredient-option]').first().click();
  await picker.waitFor({ state: 'detached' });
}
try {
  await page.goto(base);
  await click('Explore Form');
  assert.equal(await page.getByRole('button', { name: 'Interaction states', exact: true }).count(), 0);
  await click('Buttons');
  for (const name of ['Create a button', 'Continue', 'No, one size is enough', 'Continue to styles', 'Review button family']) await click(name);
  await page.getByLabel('Button sample state', { exact: true }).selectOption('focus');
  assert.equal(await measure('outlineWidth'), '2px', 'defaults apply despite an existing standalone study');
  assert.equal(await page.getByRole('combobox', { name: 'Button interaction study', exact: true }).count(), 0);
  await openAdvanced();
  await setRange('Focus width', 4, 1);
  await setRange('Focus offset', 3, 0);
  await setRange('Disabled opacity', 25, 10);
  await setRange('Hover', 16, 0);
  assert.equal(await measure('outlineWidth'), '4px');
  assert.equal(await measure('outlineOffset'), '3px');
  await page.getByLabel('Button sample state', { exact: true }).selectOption('disabled');
  assert.equal(await measure('opacity'), '0.25');
  await page.getByLabel('Button sample state', { exact: true }).selectOption('loading');
  assert.equal(await sample.getByRole('button').getAttribute('aria-busy'), 'true');
  await page.getByLabel('Button sample state', { exact: true }).selectOption('focus');
  // Metric edits must retain the family's state overrides.
  await page.getByRole('combobox', { name: 'Minimum height', exact: true }).selectOption('override');
  await page.getByRole('spinbutton', { name: 'Minimum height', exact: true }).fill('47');
  assert.equal(await measure('outlineWidth'), '4px');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/advanced-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await click('Save buttons');
  const save = page.getByRole('dialog', { name: 'Save buttons', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Stateful buttons');
  await save.getByRole('button', { name: 'Save study', exact: true }).click();
  await save.waitFor({ state: 'detached' });
  const saved = library.find(row => row.document.name === 'Stateful buttons').document;
  assert.deepEqual(saved.values.states, { ...domain.createInteractionConfiguration(), focusWidth: 4, focusOffset: 3, disabledOpacity: 25, hoverStrength: 16 });
  assert.equal(library.filter(row => row.setting === 'interaction-states').length, 1, 'saving buttons does not create another state study');
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await click('Edit Stateful buttons');
  await openAdvanced();
  assert.equal(await page.getByRole('slider', { name: 'Focus width', exact: true }).inputValue(), '4');
  await page.getByRole('navigation', { name: 'Design exploration' }).getByRole('button', { name: 'Design', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Interaction states configuration', exact: true }).count(), 0);
  for (const label of ['Color palette', 'Typeface', 'Size & Space configuration', 'Buttons configuration']) await choose(label);
  const surface = page.locator('.designs-preview-panel .design-preview-surface');
  await page.getByLabel('Interaction preview state', { exact: true }).selectOption('focus');
  assert.equal(await surface.locator('.study-button--primary:visible').first().evaluate(node => getComputedStyle(node).outlineWidth), '4px');
  await page.getByLabel('Interaction preview state', { exact: true }).selectOption('disabled');
  assert.equal(await surface.locator('.study-button--primary:visible').first().evaluate(node => getComputedStyle(node).opacity), '0.25');
  await page.getByRole('navigation', { name: 'Design exploration' }).getByRole('button', { name: 'Form', exact: true }).click();
  await click('Use default states');
  assert.equal(await page.getByRole('slider', { name: 'Focus width', exact: true }).inputValue(), '2');
  assert.equal(await page.getByRole('slider', { name: 'Disabled opacity', exact: true }).inputValue(), '40');
  assert.equal(saved.values.states.focusWidth, 4, 'reset does not change the saved snapshot');
  assert.deepEqual(errors, []);
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0);
  console.log('Button states: automatic defaults, Advanced controls, live focus/disabled/loading, independent metric edits, save/reopen, Design without a States ingredient, reset and mobile layouts passed.');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
