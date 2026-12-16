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
const base = process.env.NUANCE_BASE_URL || 'http://localhost:5173';
const artifacts = '/private/tmp/nuance-editing-bar-review';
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
const font = domain.TYPEFACES.find(font => font.id === 'google-fonts:inter');
let designs = [];
const sizingStudy = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Size & Space', domain.createSizingConfiguration(), domain.createSpacingConfiguration());
const larger = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Larger scale', { ...domain.createSizingConfiguration(), maxSize: 256 }, domain.createSpacingConfiguration());
const spacingStudy = domain.createSpacingStudy(crypto.randomUUID(), 'Rhythm', domain.createSpacingConfiguration());
const looseSpacing = domain.createSpacingStudy(crypto.randomUUID(), 'Loose rhythm', { ...domain.createSpacingConfiguration(), 'padding-card': 'size-6' });
const interactionStudy = domain.createInteractionStudy(crypto.randomUUID(), 'Quiet states', { ...domain.createInteractionConfiguration(), focusWidth: 4, disabledOpacity: 25 });
const buttonsStudy=domain.createButtonsStudy(crypto.randomUUID(),'Studio buttons',{...domain.tokenButtonConfiguration(domain.createButtonsConfiguration(),sizingStudy.resolvedTokens),states:interactionStudy.values});
const radiiStudy=domain.createRadiiStudy(crypto.randomUUID(),'Corners',domain.createRadiiConfiguration());
const bordersStudy=domain.createBordersStudy(crypto.randomUUID(),'Edges',domain.createBordersConfiguration());
let library = [sizingStudy, larger, interactionStudy, buttonsStudy, radiiStudy, bordersStudy, spacingStudy, looseSpacing].map(document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() })), colorWrites = 0, typeWrites = 0, failSave = false;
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
      const row = { ...body, id: body.id ?? url.searchParams.get('id')?.slice(3), updated_at: new Date().toISOString() }; library.unshift(row); return reply(row);
    }
    assert.equal(request.method(), 'PATCH');
    const row = library.find(row => row.id === id);
    assert.ok(row, 'updates target an existing record');
    row.document = body.document; row.updated_at = new Date().toISOString(); return reply(row);
  }
  if (url.pathname.endsWith('/designs')) {
    if (request.method() === 'GET') return reply(designs);
    const body = request.postDataJSON();
    const row = { ...body, id: body.id ?? url.searchParams.get('id')?.slice(3), updated_at: new Date().toISOString() };
    designs = [row]; return reply(row);
  }
  return reply({ statusCode: '404', message: 'Not found' }, 404);
});
const nav = page.getByRole('navigation', { name: 'Design exploration' });
const enterForm = () => page.getByRole('button', { name: 'Explore Form', exact: true }).click();
async function choose(label, index = 0) {
  await page.getByRole('button', { name: label, exact: true }).click();
  if (await page.locator('#form-edit-panel').isVisible()) {
    await page.getByRole('navigation', { name: 'Design exploration' }).getByRole('button', { name: 'Design', exact: true }).click();
    return;
  }
  const picker = page.locator('.design-ingredient-dialog');
  if (label === 'Color palette') {
    await picker.locator('[data-palette-option]').nth(index).click();
    await picker.getByRole('button', { name: 'Apply', exact: true }).click();
  } else await picker.locator('[data-ingredient-option]').nth(index).click();
  await picker.waitFor({ state: 'detached' });
}
page.on('dialog', dialog => dialog.accept());





const click = name => page.getByRole('button', { name, exact: true }).click();
const bar = page.getByRole('region', { name: 'Design editing tools', exact: true });
const preview = page.locator('.designs-preview-panel');
const surface = preview.locator('.design-preview-surface');
const inspector = page.getByRole('region', { name: 'Button inspector', exact: true });
async function settings() {
  const button = page.getByRole('button', { name: 'Preview settings', exact: true });
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
}
try {
  await page.goto(base);
  await click('View Design');
  assert.equal(await page.getByRole('tab', { name: 'Choose', exact: true }).count(), 0);
  assert.equal(await page.getByRole('tab', { name: 'Preview', exact: true }).count(), 0);
  await choose('Color palette'); await choose('Typeface'); await choose('Size & Space configuration'); await choose('Buttons configuration');
  assert.equal(await preview.isVisible(), true);
  assert.equal(await page.locator('.designs-ingredients').getByRole('button', { name: 'Color palette', exact: true }).count(), 1);
  assert.equal(await bar.count(), 0, 'desktop retains its editing column');
  const desktopColumns = await page.locator('.designs-workspace').evaluate(node => ({ sidebar: node.querySelector('.designs-ingredients').getBoundingClientRect().right, preview: node.querySelector('.designs-preview-panel').getBoundingClientRect().left }));
  assert.ok(desktopColumns.preview > desktopColumns.sidebar, 'desktop preview stays beside the editing column');
  await page.screenshot({ path: `${artifacts}/desktop-unchanged.png` });
  await settings();
  await page.getByLabel('Interaction preview state', { exact: true }).selectOption('hover');
  await page.getByLabel('Button preview size', { exact: true }).selectOption('large');
  await page.keyboard.press('Escape');
  assert.equal(await surface.getAttribute('data-state'), 'hover');
  await page.getByRole('tab', { name: 'Dashboard', exact: true }).click();
  assert.equal(await surface.getAttribute('data-template'), 'dashboard');
  await page.getByRole('tab', { name: 'Landing page', exact: true }).click();
  for (const width of [900, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await bar.waitFor({ state: 'visible' });
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' }));
    const geometry = await bar.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const header = document.querySelector('.designs-section .section-layout__heading').getBoundingClientRect();
      const preview = document.querySelector('.designs-preview-panel').getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, height: rect.height, headerBottom: header.bottom, previewWidth: preview.width, barWidth: rect.width, viewport: innerHeight };
    });
    assert.ok(Math.abs(geometry.top - geometry.headerBottom) < 2, `bar sticks directly below the heading at ${width}px`);
    assert.ok(geometry.height < 130, 'bar stays compact');
    assert.ok(geometry.bottom < geometry.viewport / 2, 'preview has visible room below the editing bar');
    assert.ok(Math.abs(geometry.previewWidth - geometry.barWidth) < 2, 'preview fills the workspace width');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/sticky-${width}.png` });
    await settings();
    assert.equal(await preview.isVisible(), true);
    assert.equal(await page.getByLabel('Button preview size', { exact: true }).inputValue(), 'large');
    const options = await page.getByRole('group', { name: 'Preview settings', exact: true }).boundingBox();
    assert.ok(options.x >= 0 && options.x + options.width <= width, 'settings menu fits the viewport');
    await page.keyboard.press('Escape');
    await choose('Typeface');
    assert.equal(await preview.isVisible(), true);
    assert.equal(await page.getByRole('tab', { name: 'Choose', exact: true }).count(), 0);
    await surface.getByRole('button', { name: 'Inspect primary button', exact: true }).click();
    await inspector.getByRole('heading', { name: 'Primary button', exact: true }).waitFor();
    assert.equal(await preview.isVisible(), true, 'inspection never replaces the preview');
    assert.equal(await bar.isVisible(), true);
    if (width <= 700) assert.ok((await page.locator('.designs-ingredients.is-inspecting').boundingBox()).y - (await bar.boundingBox()).y - (await bar.boundingBox()).height >= 100, 'mobile inspection leaves a visible area of preview above it');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/inspector-${width}.png` });
    await click('Close inspector');
    assert.equal(await inspector.count(), 0);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await surface.getByRole('button', { name: 'Inspect primary button', exact: true }).click();
  const originalFill = await surface.locator('.study-button--primary:visible').evaluate(node => getComputedStyle(node).backgroundColor);
  await inspector.getByRole('button', { name: 'Fill', exact: true }).click();
  await inspector.getByRole('group', { name: 'Fill color options', exact: true }).getByRole('button', { name: 'White', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await bar.waitFor({ state: 'detached' });
  assert.equal(await inspector.getByRole('button', { name: 'Cancel', exact: true }).isVisible(), true, 'staged inspector edits survive the breakpoint');
  assert.equal(await surface.locator('.study-button--primary:visible').evaluate(node => getComputedStyle(node).backgroundColor), originalFill);
  await inspector.getByRole('button', { name: 'Cancel', exact: true }).click();
  await click('Back to ingredients');
  assert.equal(await page.locator('.design-ingredient-grid').isVisible(), true);
  await page.setViewportSize({ width: 390, height: 900 });
  await bar.waitFor({ state: 'visible' });
  await click('Save design');
  const save = page.getByRole('dialog', { name: 'Save design', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Editing bar design');
  await save.getByRole('button', { name: /^(Save|Update) design$/, exact: true }).click();
  await save.waitFor({ state: 'detached' });
  await click('More design actions');
  assert.equal(await page.getByRole('button', { name: 'Rename design', exact: true }).isVisible(), true);
  await page.getByRole('button', { name: 'Rename design', exact: true }).click();
  const rename = page.getByRole('dialog', { name: 'Rename design', exact: true });
  await rename.getByLabel('Name', { exact: true }).fill('Renamed editing bar');
  await rename.getByRole('button', { name: 'Rename design', exact: true }).click();
  await rename.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.name, 'Renamed editing bar');
  await page.setViewportSize({ width: 1440, height: 900 });
  await bar.waitFor({ state: 'detached' });
  await click('More design actions');
  assert.equal(await page.getByRole('button', { name: 'Rename design', exact: true }).isVisible(), true, 'desktop groups secondary actions in the document menu');
  assert.equal(await page.getByRole('button', { name: 'Delete design', exact: true }).isVisible(), true);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 900 });
  assert.ok((await bar.boundingBox()).height < 130, 'saved-design actions also fit the compact mobile bar');
  await click('More design actions');
  assert.equal(await page.getByRole('button', { name: 'Delete design', exact: true }).isVisible(), true);
  await page.keyboard.press('Escape');
  await bar.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${artifacts}/saved-mobile.png` });
  assert.deepEqual(errors, []); assert.equal(colorWrites, 0); assert.equal(typeWrites, 0);
  console.log('PASS: unchanged desktop columns/actions, mobile sticky editing bar and persistent preview, independent template switch, settings, floating inspector, resize-safe drafts and saved actions.');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
