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
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/buttons'; export * from './src/nuance/domain/colorSpectrum';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-buttons-review';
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
const font = domain.TYPEFACES[0];
let designs = [];
const sizingStudy = domain.createSizingStudy(crypto.randomUUID(), 'Sizing study', domain.createSizingConfiguration());
const interactionStudy = domain.createInteractionStudy(crypto.randomUUID(), 'Quiet states', { ...domain.createInteractionConfiguration(), focusWidth: 4, disabledOpacity: 25 });
let library = [sizingStudy, interactionStudy].map(document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() })), colorWrites = 0, typeWrites = 0, failSave = false;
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


async function saveButtons(name, copy = false, replacement) {
  await page.getByRole('button', { name: 'Save buttons', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Save buttons', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (copy) await dialog.getByLabel('Save as a new study', { exact: true }).check();
  if (replacement) await dialog.getByLabel('Study to replace', { exact: true }).selectOption(replacement);
  await dialog.getByRole('button', { name: replacement ? 'Replace study' : copy || !library.some(row => row.setting === 'buttons') ? 'Save study' : 'Update study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}
try {
  await page.goto(base); await enterForm();
  await page.getByRole('button', { name: 'Buttons', exact: true }).click();
  const sample = page.getByRole('region', { name: 'Button sample', exact: true });
  const button = () => sample.getByRole('button');
  const measure = property => button().evaluate((node, property) => getComputedStyle(node)[property], property);
  assert.equal(await measure('minHeight'), '44px');
  await page.getByLabel('Horizontal padding', { exact: true }).selectOption('24px');
  assert.equal(await measure('paddingLeft'), '24px');
  await page.getByLabel('Button size', { exact: true }).selectOption('small');
  assert.equal(await measure('paddingLeft'), '12px', 'each size owns independent metrics');
  await page.getByLabel('Button size', { exact: true }).selectOption('medium');
  assert.equal(await measure('paddingLeft'), '24px');
  await page.getByRole('button', { name: 'Reset buttons', exact: true }).click();
  assert.equal(await page.getByLabel('Horizontal padding', { exact: true }).inputValue(), '16px');
  for (const variant of ['primary', 'secondary', 'outline', 'ghost', 'link']) {
    await page.getByLabel('Button variant', { exact: true }).selectOption(variant);
    await page.getByLabel('Button sample state', { exact: true }).selectOption('default');
    const background = await measure('backgroundColor');
    if (variant === 'outline') assert.equal(await measure('borderTopWidth'), '1px');
    if (variant === 'link') assert.equal(await measure('textDecorationLine'), 'underline');
    await button().hover();
    assert.notEqual(await measure('backgroundColor'), background, variant + ' real hover');
    await page.mouse.move(0, 0);
    await page.getByLabel('Button sample state', { exact: true }).selectOption('hover');
    assert.notEqual(await measure('backgroundColor'), background, variant + ' forced hover');
    await page.getByLabel('Button sample state', { exact: true }).selectOption('active');
    assert.notEqual(await measure('backgroundColor'), background);
    await page.getByLabel('Button sample state', { exact: true }).selectOption('focus');
    assert.equal(await measure('outlineWidth'), '2px');
    await page.getByLabel('Button sample state', { exact: true }).selectOption('disabled');
    assert.equal(await button().isDisabled(), true);
    assert.equal(await measure('opacity'), '0.4');
    await page.getByLabel('Button sample state', { exact: true }).selectOption('loading');
    assert.equal(await button().getAttribute('aria-busy'), 'true');
    assert.equal(await sample.getByRole('button', { name: 'Continue', exact: true }).count(), 1, 'loading keeps its accessible name');
    assert.equal(await button().isDisabled(), true);
    assert.equal(await measure('opacity'), '1', 'loading retains original contrast');
  }
  await page.getByLabel('Button icon', { exact: true }).selectOption('only');
  assert.equal(await button().getAttribute('aria-label'), 'Add item');
  await page.getByLabel('Button icon', { exact: true }).selectOption('trailing');
  await page.getByLabel('Button variant', { exact: true }).selectOption('primary');
  await page.locator('.buttons-editor__advanced summary').click();
  await page.getByLabel('Button interaction study', { exact: true }).selectOption(interactionStudy.id);
  await page.getByLabel('Button sample state', { exact: true }).selectOption('focus');
  assert.equal(await measure('outlineWidth'), '4px');
  await page.getByLabel('Button sizing study', { exact: true }).selectOption(sizingStudy.id);
  await page.getByLabel('Horizontal padding', { exact: true }).selectOption('size-2');
  assert.equal(await measure('paddingLeft'), sizingStudy.resolvedTokens[2].value + 'px');
  await page.getByLabel('Button sizing study', { exact: true }).selectOption('');
  assert.equal(await page.getByRole('button', { name: 'Save buttons', exact: true }).isDisabled(), true);
  await page.getByLabel('Button sizing study', { exact: true }).selectOption(sizingStudy.id);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/editor-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await saveButtons('Studio buttons');
  await saveButtons('Second buttons', true);
  assert.equal(library.filter(row => row.setting === 'buttons').length, 2);
  await page.getByRole('button', { name: 'Save buttons', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Save buttons', exact: true });
  await dialog.getByLabel('Save as a new study', { exact: true }).check();
  assert.equal(await dialog.getByRole('button', { name: 'Replace study', exact: true }).isDisabled(), true);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Studio buttons', exact: true }).click();
  assert.equal(await page.getByLabel('Horizontal padding', { exact: true }).inputValue(), 'size-2');
  await saveButtons('Studio buttons');
  await nav.getByRole('button', { name: 'Design', exact: true }).click();
  await choose('Color palette'); await choose('Typeface');
  await page.getByRole('button', { name: 'Buttons configuration', exact: true }).click();
  await page.getByRole('button', { name: 'Studio buttons', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Save design', exact: true }).isDisabled(), true, 'missing sizing source blocks saving');
  await choose('Sizing configuration');
  await choose('Interaction states configuration');
  const surface = page.locator('.designs-preview-panel .design-preview-surface');
  const primary = () => surface.locator('.study-button--primary:visible');
  const state = page.getByLabel('Interaction preview state', { exact: true });
  for (const template of ['Landing page', 'Dashboard']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    assert.equal(await primary().evaluate(node => getComputedStyle(node).paddingLeft), sizingStudy.resolvedTokens[2].value + 'px');
    await page.getByLabel('Button preview size', { exact: true }).selectOption('small');
    assert.equal(await primary().evaluate(node => getComputedStyle(node).minHeight), '36px');
    await page.getByLabel('Button preview size', { exact: true }).selectOption('medium');
    await state.selectOption('focus');
    assert.equal(await primary().evaluate(node => getComputedStyle(node).outlineWidth), '4px');
    await state.selectOption('disabled');
    assert.equal(await primary().isDisabled(), true);
    assert.equal(await primary().evaluate(node => getComputedStyle(node).opacity), '0.25');
    await state.selectOption('loading');
    assert.equal(await primary().getAttribute('aria-busy'), 'true');
    await state.selectOption('default');
  }
  await page.getByRole('tab', { name: 'Landing page', exact: true }).click();
  await page.getByRole('button', { name: 'Color palette', exact: true }).click();
  const colorDialog = page.getByRole('dialog', { name: 'Choose Color', exact: true });
  await colorDialog.getByRole('button', { name: 'Interaction colors', exact: true }).click();
  await colorDialog.getByRole('button', { name: 'Hover', exact: true }).click();
  await colorDialog.getByRole('group', { name: 'Hover color options', exact: true }).getByRole('button', { name: 'Black', exact: true }).click();
  await colorDialog.getByRole('button', { name: 'Text on accent', exact: true }).click();
  await colorDialog.getByRole('group', { name: 'Text on accent color options', exact: true }).getByRole('button', { name: 'White', exact: true }).click();
  await colorDialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await state.selectOption('hover');
  for (const action of await surface.locator('.study-button:visible').all()) {
    assert.equal(await action.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(0, 0, 0)');
    assert.equal(await action.evaluate(node => getComputedStyle(node).color), 'rgb(255, 255, 255)');
  }
  await state.selectOption('default');
  await page.getByRole('button', { name: 'Borders configuration', exact: true }).click();
  await page.getByRole('button', { name: 'No borders', exact: true }).click();
  assert.equal(await surface.locator('.study-button--outline:visible').evaluate(node => getComputedStyle(node).borderTopWidth), '0px');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    if (width < 1024) await page.getByRole('tab', { name: 'Preview', exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/design-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Save design', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('Button design');
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.ok(designs[0].document.forms.some(form => form.setting === 'buttons'));
  library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const thumbnail = page.locator('.saved-design-card .design-preview-surface');
  assert.equal(await thumbnail.locator('button').count(), 0);
  await page.getByRole('button', { name: 'Edit Button design', exact: true }).click();
  assert.equal(await primary().evaluate(node => getComputedStyle(node).paddingLeft), sizingStudy.resolvedTokens[2].value + 'px');
  assert.equal(await surface.getAttribute('data-buttons-id'), designs[0].document.forms.find(form => form.setting === 'buttons').id);
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0);
  assert.deepEqual(errors, []);
  console.log('Buttons: variants, sizes, real and forced states, icons/loading, sizing dependencies, two slots, saved editing, both templates, No borders, mobile, and snapshot reopening passed.');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
