// Interaction-state checks use synthetic account data and intercepted external requests.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-interactions-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/colorSpectrum';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-interactions-review';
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
  const picker = page.locator('.design-ingredient-dialog');
  if (label === 'Color palette') {
    const palette = picker.getByLabel('Palette', { exact: true });
    const id = await palette.locator('option').nth(index + 1).getAttribute('value');
    await palette.selectOption(id);
    await picker.getByRole('button', { name: 'Apply', exact: true }).click();
  } else await picker.locator('[data-ingredient-option]').nth(index).click();
  await picker.waitFor({ state: 'detached' });
}
page.on('dialog', dialog => dialog.accept());

async function range(label, count) {
  const slider = page.getByRole('slider', { name: label, exact: true });
  await slider.press('Home');
  for (let index = 0; index < count; index++) await slider.press('ArrowRight');
}
async function saveStates(name, copy = false) {
  await page.getByRole('button', { name: 'Save interaction states', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Save interaction states', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (copy) await dialog.getByLabel('Save as a new study', { exact: true }).check();
  await dialog.getByRole('button', { name: copy || !library.length ? 'Save study' : 'Update study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}
const rgb = hex => `rgb(${[1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)).join(', ')})`;
try {
  await page.goto(base); await enterForm();
  await page.getByRole('button', { name: 'Interaction states', exact: true }).click();
  const sample = page.getByRole('region', { name: 'Interaction sample', exact: true });
  const sampleButton = sample.getByRole('button', { name: 'Continue', exact: true });
  assert.equal(await page.getByRole('button', { name: 'Save interaction states', exact: true }).isEnabled(), true, 'States need no sizing study');
  const baseColor = await sampleButton.evaluate(n => getComputedStyle(n).backgroundColor);
  await range('Hover', 16);
  await page.getByLabel('Sample state', { exact: true }).selectOption('hover');
  assert.notEqual(await sampleButton.evaluate(n => getComputedStyle(n).backgroundColor), baseColor);
  await page.getByRole('button', { name: 'Reset interaction states', exact: true }).click();
  assert.equal(await page.getByRole('slider', { name: 'Hover', exact: true }).inputValue(), '8');
  await range('Hover', 16); await range('Pressed', 24); await range('Focus width', 3); await range('Focus offset', 3); await range('Disabled opacity', 15);
  await page.getByLabel('Sample state', { exact: true }).selectOption('focus');
  assert.equal(await sampleButton.evaluate(n => getComputedStyle(n).outlineWidth), '4px');
  assert.equal(await sampleButton.evaluate(n => getComputedStyle(n).outlineOffset), '3px');
  await page.getByLabel('Sample state', { exact: true }).selectOption('disabled');
  assert.equal(await sampleButton.isDisabled(), true);
  assert.equal(await sampleButton.evaluate(n => getComputedStyle(n).opacity), '0.25');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/form-states-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await saveStates('Quiet states');
  assert.equal(library[0].setting, 'interaction-states');
  assert.equal(library[0].document.values.focusWidth, 4);
  await saveStates('Second states', true);
  assert.equal(library.length, 2);
  await page.getByRole('button', { name: 'Save interaction states', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Save interaction states', exact: true });
  await dialog.getByLabel('Save as a new study', { exact: true }).check();
  await dialog.getByRole('combobox', { name: 'Study to replace', exact: true }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Replace study', exact: true }).isDisabled(), true);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Quiet states', exact: true }).click();
  assert.equal(await page.getByRole('slider', { name: 'Hover', exact: true }).inputValue(), '16');
  await saveStates('Quiet states');
  assert.equal(library.length, 2, 'Update succeeds at capacity');
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Second states', exact: true }).click();
  await page.getByText('Study deleted.', { exact: true }).waitFor();
  assert.equal(library.length, 1);
  await nav.getByRole('button', { name: 'Design', exact: true }).click();
  await choose('Color palette'); await choose('Typeface');
  await page.getByRole('button', { name: 'Interaction states configuration', exact: true }).click();
  await page.getByRole('button', { name: 'Quiet states', exact: true }).click();
  const surface = page.locator('.designs-preview-panel .design-preview-surface');
  const previewButton = () => surface.locator('button.preview-button:visible');
  const state = page.getByLabel('Interaction preview state', { exact: true });
  const css = key => surface.evaluate((n, key) => n.style.getPropertyValue(key), key);
  await previewButton().hover();
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).backgroundColor), rgb(await css('--interaction-hover')));
  await page.mouse.down();
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).backgroundColor), rgb(await css('--interaction-active')));
  await page.mouse.up();
  await previewButton().press('Tab'); await page.keyboard.press('Shift+Tab');
  assert.equal(await previewButton().evaluate(n => n === document.activeElement), true);
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).outlineWidth), '4px');
  for (const template of ['Landing page', 'Dashboard']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    await state.selectOption('hover');
    assert.equal(await previewButton().evaluate(n => getComputedStyle(n).backgroundColor), rgb(await css('--interaction-hover')));
    await state.selectOption('active');
    assert.equal(await previewButton().evaluate(n => getComputedStyle(n).backgroundColor), rgb(await css('--interaction-active')));
    await state.selectOption('focus');
    assert.equal(await previewButton().evaluate(n => getComputedStyle(n).outlineWidth), '4px');
    await state.selectOption('disabled');
    assert.equal(await previewButton().isDisabled(), true);
    assert.equal(await previewButton().evaluate(n => getComputedStyle(n).opacity), '0.25');
  }
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    if (width < 1024) await page.getByRole('tab', { name: 'Preview', exact: true }).click();
    await state.selectOption('focus');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/design-states-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole('button', { name: 'Switch to light theme', exact: true }).click();
  await page.screenshot({ path: `${artifacts}/design-states-light.png`, fullPage: true });
  await page.getByRole('button', { name: 'Color palette', exact: true }).click();
  const colorDialog = page.locator('.design-color-dialog');
  assert.equal(await colorDialog.getByRole('button', { name: 'Interaction colors', exact: true }).getAttribute('aria-expanded'), 'false');
  await colorDialog.getByRole('button', { name: 'Interaction colors', exact: true }).click();
  const originalHover = await css('--interaction-hover');
  await colorDialog.getByRole('button', { name: 'Hover', exact: true }).click();
  let picker = colorDialog.getByRole('group', { name: 'Hover color options', exact: true });
  await picker.locator('.design-color-picker__family[data-color-id]').first().click();
  const mappedHover = (await picker.locator('[data-step="200"]').getAttribute('aria-label')).match(/#[0-9A-F]{6}/)[0];
  await picker.locator('[data-step="200"]').click();
  await colorDialog.getByRole('button', { name: 'Focus ring', exact: true }).click();
  picker = colorDialog.getByRole('group', { name: 'Focus ring color options', exact: true });
  await picker.getByRole('button', { name: 'Black', exact: true }).click();
  assert.equal(await css('--interaction-hover'), originalHover, 'State color changes wait for Apply');
  await colorDialog.getByRole('button', { name: 'Apply', exact: true }).click();
  assert.equal(await css('--interaction-hover'), mappedHover);
  assert.equal(await css('--interaction-focus'), '#000000');
  await state.selectOption('hover');
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).backgroundColor), rgb(mappedHover));
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Save design', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('Interactive design');
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.forms[0].setting, 'interaction-states');
  assert.equal(designs[0].document.colorSettings.roles.hover.step, 200);
  library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const thumbnail = page.locator('.saved-design-card .design-preview-surface');
  assert.equal(await thumbnail.getAttribute('data-interaction-id'), designs[0].document.forms[0].id);
  assert.equal(await thumbnail.locator('button').count(), 0);
  await page.getByRole('button', { name: 'Edit Interactive design', exact: true }).click();
  assert.equal(await css('--interaction-hover'), mappedHover);
  await state.selectOption('focus');
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).outlineWidth), '4px');
  assert.equal(await previewButton().evaluate(n => getComputedStyle(n).outlineColor), 'rgb(0, 0, 0)');
  await page.getByRole('button', { name: /Open account for/ }).click();
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.getByRole('button', { name: 'Close account', exact: true }).click();
  await page.getByRole('button', { name: 'Explore Form', exact: true }).click();
  await page.getByRole('button', { name: 'Interaction states', exact: true }).click();
  assert.equal(await page.getByRole('slider', { name: 'Hover', exact: true }).inputValue(), '8', 'Signing out clears the owner’s Form drafts');
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0); assert.deepEqual(errors, []);
  console.log(`Interaction states passed: controls, reset, all states, independent two-slot saves, update/delete, real hover/press/focus, semantic color approval, both templates, source-independent snapshots, mobile layout and sign-out. Artifacts: ${artifacts}`);
} catch (failure) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw failure; }
finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
