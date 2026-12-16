// Run with NUANCE_ALIAS_TOOL=radii or borders to exercise either tool through the same shared workflow.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-alias-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const tool = ['radii', 'borders'].includes(process.env.NUANCE_ALIAS_TOOL) ? process.env.NUANCE_ALIAS_TOOL : 'spacing';
const toolLabel = { radii: 'Radii', borders: 'Borders', spacing: 'Spacing' }[tool];
const editedRole = { radii: 'radius-size-02', borders: 'border-size-02', spacing: 'gap-size-02' }[tool];
const snapshotValue = tool === 'radii' ? '--preview-radius-card' : tool === 'borders' ? '--preview-border-card-width' : '--preview-gap';
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = `/private/tmp/nuance-${tool}-review`;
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
const source = () => page.getByLabel('Preview with sizing study', { exact: true });
const saveAction = () => page.getByRole('button', { name: `Save ${tool} scheme`, exact: true });
const aliasRows = () => library.filter(item => item.setting === tool);
async function save(name, copy = false) {
  await saveAction().click();
  const dialog = page.getByRole('dialog', { name: `Save ${tool} scheme`, exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (copy) await dialog.getByLabel('Save as a new study').check();
  await dialog.getByRole('button', { name: copy || !aliasRows().length ? 'Save study' : 'Update study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}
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
const sizing = domain.createSizingStudy(crypto.randomUUID(), 'Eight steps', { ...domain.createSizingConfiguration(), steps: 8, maxSize: 128, precision: 2 });
const short = domain.createSizingStudy(crypto.randomUUID(), 'Six steps', { ...domain.createSizingConfiguration(), steps: 6, maxSize: 72, precision: 2 });
const row = document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() });
page.on('dialog', dialog => dialog.accept());
try {
  await page.goto(base); await enterForm();
  await page.getByRole('button', { name: toolLabel, exact: true }).click();
  await page.getByRole('button', { name: 'Create a sizing study', exact: true }).waitFor();
  if (tool === 'borders') {
    await page.waitForFunction(() => !document.querySelector('[aria-label="Save borders scheme"]').disabled);
    assert.equal(await source().inputValue(), '');
    assert.equal(await page.locator('.borders-example__card').evaluate(n => getComputedStyle(n).borderTopWidth), '1px');
    await save('Fixed widths');
    assert.equal(aliasRows()[0].document.values.widths['border-size-02'], '1px');
    await nav.getByRole('button', { name: 'Design', exact: true }).click();
    await page.getByRole('tab', { name: 'Landing page', exact: true, selected: true }).waitFor();
    await choose('Color palette'); await choose('Typeface'); await choose('Borders configuration');
    assert.equal(await page.getByRole('button', { name: 'Save design', exact: true }).isEnabled(), true, 'A fixed-width border design needs no sizing selection');
    await page.screenshot({ path: `${artifacts}/design-fixed-borders.png`, fullPage: true });
  } else assert.equal(await saveAction().isDisabled(), true);
  library = [row(sizing), row(short)];
  if (tool !== 'spacing') library.push(row(domain.createSpacingStudy(crypto.randomUUID(), 'Existing spacing', { 'gap-size-01': 'size-1', 'gap-size-02': 'size-3', 'gap-size-03': 'size-5', 'padding-card': 'size-4', 'padding-section': 'size-6' })));
  if (tool === 'borders') library.push(row(domain.createRadiiStudy(crypto.randomUUID(), 'Existing radii', { 'radius-size-01': 'pill', 'radius-size-02': 'size-2', 'radius-size-03': 'size-3' })));
  await page.reload(); await enterForm();
  await page.getByRole('button', { name: toolLabel, exact: true }).click();
  await source().selectOption(sizing.id);
  assert.equal(await page.getByLabel(editedRole, { exact: true }).inputValue(), tool === 'borders' ? '1px' : tool === 'radii' ? 'size-2' : 'size-3');
  if (tool === 'radii') {
    await page.getByLabel('radius-size-01', { exact: true }).selectOption('size-0');
    assert.equal(await page.locator('.radii-example__control').evaluate(n => getComputedStyle(n).borderRadius), '0px');
    await page.getByRole('button', { name: 'Reset radii scheme', exact: true }).click();
    assert.equal(await page.getByLabel('radius-size-01', { exact: true }).inputValue(), 'size-1');
    await page.getByLabel('radius-size-01', { exact: true }).selectOption('pill');
    assert.equal(await page.locator('.radii-example__control').evaluate(n => getComputedStyle(n).borderRadius), '999px');
  }
  if (tool === 'borders') {
    await page.getByLabel('border-size-01', { exact: true }).selectOption('none');
    assert.equal(await page.locator('.borders-example__control').evaluate(n => getComputedStyle(n).borderTopWidth), '0px');
    await page.getByLabel('Border style', { exact: true }).selectOption('dotted');
    assert.equal(await page.locator('.borders-example__card').evaluate(n => getComputedStyle(n).borderTopStyle), 'dotted');
    await page.getByRole('button', { name: 'Reset borders scheme', exact: true }).click();
    assert.equal(await page.getByLabel('border-size-01', { exact: true }).inputValue(), '1px');
    assert.equal(await page.getByLabel('Border style', { exact: true }).inputValue(), 'solid');
    await page.getByLabel('Border style', { exact: true }).selectOption('dashed');
    await page.getByLabel('Border color role', { exact: true }).selectOption('text');
    await page.screenshot({ path: `${artifacts}/borders-default.png`, fullPage: true });
  }
  await page.getByLabel(editedRole, { exact: true }).selectOption('size-8');
  assert.equal(await page.locator(tool === 'borders' ? '.borders-example__card' : tool === 'radii' ? '.radii-example__card' : '.spacing-example__card').first().evaluate((n, tool) => tool === 'borders' ? getComputedStyle(n).borderTopWidth : tool === 'radii' ? getComputedStyle(n).borderRadius : getComputedStyle(n).rowGap, tool), '128px');
  failSave = true;
  await saveAction().click();
  const failed = page.getByRole('dialog');
  await failed.getByRole('button', { name: 'Save study', exact: true }).click();
  await failed.getByRole('alert').waitFor();
  await failed.getByRole('button', { name: 'Cancel', exact: true }).click();
  await save('Airy');
  assert.equal(aliasRows().length, 1);
  assert.deepEqual(aliasRows()[0].document.resolvedTokens, []);
  assert.equal((tool === 'borders' ? aliasRows()[0].document.values.widths : aliasRows()[0].document.values)[editedRole], 'size-8');
  await source().selectOption(short.id);
  await page.getByRole('alert').getByText(/scale has no size-8/).waitFor();
  assert.equal(await saveAction().isDisabled(), true);
  if (tool === 'radii') {
    await page.getByRole('tab', { name: 'Explore', exact: true }).click();
    await page.getByRole('button', { name: 'Spacing', exact: true }).click();
    await source().selectOption(sizing.id);
    await page.getByLabel('gap-size-02', { exact: true }).selectOption('size-2');
    await page.getByRole('tab', { name: 'Explore', exact: true }).click();
    await page.getByRole('button', { name: 'Radii', exact: true }).click();
    assert.equal(await source().inputValue(), short.id, 'Tools retain their independent preview sizing choices');
    assert.equal(await page.getByLabel(editedRole, { exact: true }).inputValue(), 'size-8');
    assert.equal(await saveAction().isDisabled(), true);
  }
  await source().selectOption(sizing.id);
  await page.getByLabel(editedRole, { exact: true }).selectOption('size-2');
  await save('Compact', true);
  assert.equal(aliasRows().length, 2);
  await saveAction().click();
  const full = page.getByRole('dialog');
  await full.getByLabel('Save as a new study').check();
  const replacementNames = await full.getByLabel('Study to replace').locator('option').allTextContents();
  assert.deepEqual(replacementNames, ['Choose a study…', 'Compact', 'Airy']);
  await full.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.screenshot({ path: `${artifacts}/${tool}-desktop.png`, fullPage: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/${tool}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Compact', exact: true }).click();
  await page.getByText('Study deleted.', { exact: true }).waitFor();
  assert.equal(library.filter(item => item.setting === 'sizing').length, 2);
  await page.getByRole('button', { name: 'Edit Airy', exact: true }).click();
  assert.equal(await page.getByLabel(editedRole, { exact: true }).inputValue(), 'size-8');
  await page.reload(); await enterForm();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Airy', exact: true }).click();
  await source().selectOption(sizing.id);
  assert.equal(await page.getByLabel(editedRole, { exact: true }).inputValue(), 'size-8');
  await nav.getByRole('button', { name: 'Design', exact: true }).click();
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await choose('Color palette'); await choose('Typeface'); await choose(`${toolLabel} configuration`);
  await page.getByRole('alert').getByText(/Choose a sizing study/).waitFor();
  const saveDesign = () => page.getByRole('button', { name: 'Save design', exact: true });
  assert.equal(await saveDesign().isDisabled(), true);
  await choose('Sizing configuration', 1);
  await page.getByRole('alert').getByText(/has no size-8/).waitFor();
  assert.equal(await saveDesign().isDisabled(), true);
  await choose('Sizing configuration', 0);
  assert.equal(await saveDesign().isEnabled(), true);
  if (tool !== 'spacing') await choose('Spacing configuration');
  if (tool === 'borders') await choose('Radii configuration');
  const surface = page.locator('.designs-preview-panel .design-preview-surface');
  for (const template of ['Landing page', 'Dashboard']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    const keys = tool === 'borders' ? ['--preview-border-control-width', '--preview-border-card-width', '--preview-border-panel-width', '--preview-border-style'] : tool === 'radii' ? ['--preview-radius-control', '--preview-radius-card', '--preview-radius-panel'] : ['--preview-small-gap', '--preview-gap', '--preview-layout-gap', '--preview-padding', '--preview-section-gap'];
    const styles = await surface.evaluate((n, keys) => keys.map(key => n.style.getPropertyValue(key)), keys);
    assert.deepEqual(styles, tool === 'borders' ? ['1px', '128px', '1px', 'dashed'] : tool === 'radii' ? ['999px', '128px', `${sizing.resolvedTokens[3].value}px`] : [1, 8, 5, 4, 6].map(index => `${sizing.resolvedTokens[index].value}px`));
    if (tool === 'radii') assert.equal(await page.locator('.preview-button:visible').first().evaluate(n => getComputedStyle(n).borderRadius), '999px');
    if (tool === 'borders') {
      assert.equal(await surface.evaluate(n => n.style.getPropertyValue('--preview-border')), await surface.evaluate(n => n.style.getPropertyValue('--preview-ink')));
      const borderedCard = page.locator(template === 'Dashboard' ? '.preview-metrics > div' : '.preview-features > div').first();
      assert.equal(await borderedCard.evaluate(n => getComputedStyle(n).borderTopWidth), '128px');
      assert.equal(await borderedCard.evaluate(n => getComputedStyle(n).borderTopStyle), 'dashed');
    }
    const card = page.locator(template === 'Dashboard' ? '.preview-metrics > div' : '.preview-art').first();
    if (tool === 'radii') assert.equal(await card.evaluate(n => getComputedStyle(n).borderRadius), `${sizing.resolvedTokens[template === 'Dashboard' ? 8 : 3].value}px`);
  }
  await page.screenshot({ path: `${artifacts}/design-with-${tool}.png`, fullPage: true });
  await saveDesign().click();
  const dialog = page.getByRole('dialog', { name: 'Save design', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(`${toolLabel} design`);
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.forms.length, tool === 'borders' ? 4 : tool === 'radii' ? 3 : 2);
  const snapshot = structuredClone(designs[0].document);
  library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const card = page.locator('#designs-saved-panel .saved-design-card');
  assert.equal(await card.getByRole('img').count(), tool === 'borders' ? 6 : tool === 'radii' ? 5 : 4);
  assert.deepEqual(await card.getByRole('img').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label').split(':')[0])), tool === 'borders' ? ['Color', 'Type', 'Sizing', 'Spacing', 'Radii', 'Borders'] : tool === 'radii' ? ['Color', 'Type', 'Sizing', 'Spacing', 'Radii'] : ['Color', 'Type', 'Sizing', 'Spacing']);
  const miniature = card.locator('.design-preview-surface');
  assert.equal(await miniature.getAttribute(`data-${tool}-id`), snapshot.forms.find(item => item.setting === tool).id);
  assert.equal(await miniature.evaluate((n, key) => n.style.getPropertyValue(key), tool === 'borders' ? '--preview-border-card-width' : tool === 'radii' ? '--preview-radius-control' : '--preview-gap'), tool === 'radii' ? '999px' : '128px');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/saved-design-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  const openThumbnail = page.getByRole('button', { name: `Open design ${toolLabel} design`, exact: true });
  await openThumbnail.hover();
  assert.equal(await openThumbnail.evaluate(n => getComputedStyle(n).backgroundColor), 'rgba(0, 0, 0, 0)', 'Hover keeps the preview visible');
  await openThumbnail.focus();
  await openThumbnail.press('Enter');
  assert.equal(await surface.getAttribute(`data-${tool}-id`), snapshot.forms.find(item => item.setting === tool).id);
  assert.equal(await surface.evaluate((n, key) => n.style.getPropertyValue(key), snapshotValue), '128px');
  if (tool === 'radii') assert.equal(await surface.evaluate(n => n.style.getPropertyValue('--preview-radius-control')), '999px');
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0); assert.deepEqual(errors, []);
  console.log(`${toolLabel} passed: mappings, exact pixels, missing steps, independent two-slot quotas, persistence, both design templates and source-independent snapshots. Artifacts: ${artifacts}`);
} catch (failure) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw failure; } finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
