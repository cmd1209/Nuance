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
const artifacts = '/private/tmp/nuance-surfaces-review';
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
let composition = domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[0]));
for (const [index, color] of composition.colors.entries()) composition = domain.updateColor(composition, color.id, ['#F6F4EF', '#486C5B', '#202B25', '#C9B89A'][index % 4]);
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
const rgb = hex => `rgb(${[1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)).join(', ')})`;
try {
  await page.goto(base);
  await click('Explore Form'); await click('Surface treatment');
  assert.equal(await page.locator('.surfaces-editor__sample').count(), 5);
  await page.getByLabel('Hero surface', { exact: true }).selectOption('accent');
  await page.getByLabel('Studio & services surface', { exact: true }).selectOption('subtle');
  await page.getByLabel('Contact section surface', { exact: true }).selectOption('inverse');
  const tint = page.getByRole('slider', { name: 'Subtle tint', exact: true });
  await tint.press('Home'); for (let index = 1; index < 12; index++) await tint.press('ArrowRight');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/editor-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await click('Save surface treatment');
  const dialog = page.getByRole('dialog', { name: 'Save surface treatment', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('Studio surfaces');
  await dialog.getByRole('button', { name: 'Save study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  const saved = library.find(row => row.document.name === 'Studio surfaces').document;
  assert.equal(saved.setting, 'surface-treatment');
  assert.equal(saved.values.subtleStrength, 12);
  assert.equal(saved.values.assignments.hero, 'accent');
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await click('Edit Studio surfaces');
  assert.equal(await page.getByLabel('Hero surface', { exact: true }).inputValue(), 'accent');
  assert.equal(await tint.inputValue(), '12');
  await nav.getByRole('button', { name: 'Design', exact: true }).click();
  await choose('Color palette'); await choose('Typeface'); await choose('Size & Space configuration'); await choose('Buttons configuration');
  await choose('Surface treatment configuration');
  const surface = page.locator('.designs-preview-panel .design-preview-surface');
  const landing = surface.locator('.preview-landing:visible');
  assert.equal(await landing.locator('[data-surface-slot="hero"]').getAttribute('data-surface'), 'accent');
  assert.equal(await landing.locator('[data-surface-slot="studio"]').getAttribute('data-surface'), 'subtle');
  assert.equal(await landing.locator('[data-surface-slot="contact"]').getAttribute('data-surface'), 'inverse');
  assert.equal(await landing.locator('[data-surface-slot="cards"]').first().getAttribute('data-surface'), 'raised');
  const contact = landing.locator('[data-surface-slot="contact"]');
  const colors = await contact.evaluate(node => ({ background: getComputedStyle(node).backgroundColor, text: getComputedStyle(node).color }));
  assert.notEqual(colors.background, colors.text);
  const footerLink = landing.locator('[data-surface-slot="footer"] .study-button--link');
  assert.notEqual(await footerLink.evaluate(node => getComputedStyle(node).color), await surface.evaluate(node => getComputedStyle(node).color), 'transparent buttons adapt to the inverse surface');
  await footerLink.click();
  await page.getByRole('region', { name: 'Button inspector', exact: true }).waitFor();
  await click('Back to ingredients');
  for (const width of [1440, 900, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await surface.screenshot({ path: `${artifacts}/landing-${width}.png` });
    assert.equal(await landing.evaluate(node => node.scrollWidth > node.clientWidth), false);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('tab', { name: 'Dashboard', exact: true }).click();
  assert.equal(await surface.locator('.preview-metrics [data-surface="raised"]').count(), 3);
  await page.getByRole('tab', { name: 'Landing page', exact: true }).click();
  await click('Save design');
  const save = page.getByRole('dialog', { name: 'Save design', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Layered studio');
  await save.getByRole('button', { name: 'Save design', exact: true }).click();
  await save.waitFor({ state: 'detached' });
  assert.deepEqual(designs[0].document.forms.find(form => form.setting === 'surface-treatment').values, saved.values);
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const thumbnail = page.locator('.saved-design-card').filter({ hasText: 'Layered studio' }).locator('.design-preview-surface');
  assert.equal(await thumbnail.locator('[data-surface-slot="hero"]').getAttribute('data-surface'), 'accent');
  assert.equal(await thumbnail.locator('button').count(), 0);
  library = [];
  await page.reload();
  await click('View Design'); await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await click('Edit Layered studio');
  assert.equal(await landing.locator('[data-surface-slot="hero"]').getAttribute('data-surface'), 'accent', 'snapshots survive library deletion');
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0);
  assert.deepEqual(errors, []);
  console.log('Surfaces: five variants, assignments, live settings, save/reopen, Design integration, contextual buttons, mobile layouts, dashboard containers and independent saved snapshots passed.');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
