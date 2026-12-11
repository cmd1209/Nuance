// Local browser checks use a synthetic account and intercept every external request.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-buttons-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/buttons'; export * from './src/nuance/domain/spacing';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-button-setup-review';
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
let designs = [];
const sizingStudy = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Size & Space', domain.createSizingConfiguration(), domain.createSpacingConfiguration());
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
  if (url.pathname.endsWith('/compositions')) { if (request.method() !== 'GET') colorWrites++; return reply([]); }
  if (url.pathname.endsWith('/typeface_favorites')) { if (request.method() !== 'GET') typeWrites++; return reply([]); }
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
const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
const sample = page.getByRole('region', { name: 'Button sample', exact: true });
const measure = property => sample.getByRole('button').evaluate((node, property) => getComputedStyle(node)[property], property);
async function openSetup() {
  await page.goto(base);
  await click('Explore Form');
  await click('Buttons');
  await heading('Let’s create a button.');
  assert.equal(await page.getByLabel('Button variant', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Save buttons', exact: true }).isDisabled(), true);
  assert.equal(await page.locator('.buttons-setup__size-preview .study-button').count(), 1);
  await page.screenshot({ path: `${artifacts}/start.png`, fullPage: true });
  await click('Create a button');
  await heading('Start with your first button.');
}
async function overrideHeight(value) {
  await page.getByRole('combobox', { name: 'Minimum height', exact: true }).selectOption('override');
  await page.getByRole('spinbutton', { name: 'Minimum height', exact: true }).fill(value);
}
async function review() {
  await click('Continue to styles');
  await heading('Which styles do you need?');
  await page.getByRole('checkbox', { name: 'Ghost', exact: true }).check();
  await click('Review button family');
  await heading('Your button family.');
  assert.equal(await page.getByRole('button', { name: 'Save buttons', exact: true }).isEnabled(), true);
}
try {
  // One size: skip both extra sizes, choose an icon and a ghost variant, then save and reopen.
  await openSetup();
  await overrideHeight('');
  assert.equal(await page.getByRole('button', { name: 'Continue', exact: true }).isDisabled(), true);
  await page.getByRole('spinbutton', { name: 'Minimum height', exact: true }).fill('47');
  await click('Continue');
  await heading('Do you need more than one size?');
  await page.screenshot({ path: `${artifacts}/second-size-question.png`, fullPage: true });
  assert.equal(await page.getByRole('heading', { name: 'Do you need more than one size?', exact: true }).evaluate(node => node === document.activeElement), true);
  await click('No, one size is enough');
  await heading('Does your button need an icon?');
  assert.equal(await page.getByRole('heading', { name: 'Do you need more than two sizes?', exact: true }).count(), 0);
  await page.getByRole('checkbox', { name: 'Trailing icon', exact: true }).check();
  await review();
  assert.deepEqual(await page.getByLabel('Button size', { exact: true }).locator('option').evaluateAll(nodes => nodes.map(node => node.value)), ['medium']);
  assert.deepEqual(await page.getByLabel('Button variant', { exact: true }).locator('option').evaluateAll(nodes => nodes.map(node => node.value)), ['primary', 'ghost']);
  assert.deepEqual(await page.getByLabel('Button icon', { exact: true }).locator('option').evaluateAll(nodes => nodes.map(node => node.value)), ['none', 'trailing']);
  assert.equal(await measure('minHeight'), '47px');
  await page.getByLabel('Button variant', { exact: true }).selectOption('ghost');
  await page.getByLabel('Button icon', { exact: true }).selectOption('trailing');
  assert.equal(await sample.locator('svg').count(), 1);
  await page.getByLabel('Button sample state', { exact: true }).selectOption('disabled');
  assert.equal(await sample.getByRole('button').isDisabled(), true);
  await page.getByLabel('Button sample state', { exact: true }).selectOption('default');
  await click('Save buttons');
  const dialog = page.getByRole('dialog', { name: 'Save buttons', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('Guided family');
  await dialog.getByRole('button', { name: 'Save study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(library.find(row => row.setting === 'buttons').document.values.options,
    { sizes: ['medium'], variants: ['primary', 'ghost'], icons: ['none', 'trailing'] });
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await click('Edit Guided family');
  await heading('Your button family.');
  assert.equal(await page.getByLabel('Button size', { exact: true }).locator('option').count(), 1);
  assert.equal(await measure('minHeight'), '47px');
  await click('1 size · Edit sizes');
  await click('Yes, add a second size');
  await overrideHeight('35');
  await click('Continue');
  await heading('Do you need more than two sizes?');
  await click('No, two sizes are enough');
  await click('Continue to styles');
  await click('Review button family');
  assert.deepEqual(await page.getByLabel('Button size', { exact: true }).locator('option').evaluateAll(nodes => nodes.map(node => node.value)), ['small', 'medium']);
  await page.getByLabel('Button size', { exact: true }).selectOption('small');
  assert.equal(await measure('minHeight'), '35px');
  await page.getByLabel('Button size', { exact: true }).selectOption('medium');
  assert.equal(await measure('minHeight'), '47px');

  // Add a third size and revisit decisions without losing the independent measurements.
  await click('2 sizes · Edit sizes');
  await click('Yes, add a second size');
  assert.equal(await page.getByRole('spinbutton', { name: 'Minimum height', exact: true }).inputValue(), '35');
  await click('Continue');
  await click('Yes, add a third size');
  await overrideHeight('59');
  await click('Continue');
  await click('Back');
  await heading('Create a larger button.');
  assert.equal(await page.getByRole('spinbutton', { name: 'Minimum height', exact: true }).inputValue(), '59');
  await click('Continue');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/icons-${width}.png`, fullPage: true });
  }
  await click('Continue to styles');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/styles-${width}.png`, fullPage: true });
  }
  await click('Review button family');
  assert.equal(await page.getByLabel('Button size', { exact: true }).locator('option').count(), 3);
  for (const [size, height] of [['small', '35px'], ['medium', '47px'], ['large', '59px']]) {
    await page.getByLabel('Button size', { exact: true }).selectOption(size);
    assert.equal(await measure('minHeight'), height);
  }
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/review-${width}.png`, fullPage: true });
  }
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0);
  assert.deepEqual(errors, []);
  console.log('Button setup: one/two/three sizes, invalid input, independent dimensions, back navigation, icons/styles, save/reopen, focus and mobile layouts passed.');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
