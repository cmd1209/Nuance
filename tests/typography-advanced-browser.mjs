// Run with NUANCE_ALIAS_TOOL=radii or borders to exercise either tool through the same shared workflow.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-typography-advanced-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-typography-advanced-review';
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
  if (url.pathname.endsWith('/compositions')) { if (request.method() !== 'GET') colorWrites++; return reply([{ id: composition.id, document: composition, updated_at: new Date().toISOString() }]); }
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
  const dialog = page.locator('.design-ingredient-dialog');
  if (label === 'Color palette') {
    const palette = dialog.getByLabel('Palette', { exact: true });
    const id = await palette.locator('option').nth(index + 1).getAttribute('value');
    await palette.selectOption(id);
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  } else await dialog.locator('[data-ingredient-option]').nth(index).click();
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
  await page.getByRole('tab', { name: 'Landing page', exact: true, selected: true }).waitFor();
  await choose('Color palette'); await choose('Typeface');
  await typeTile.click(); await picker.getByRole('button', { name: 'Advanced', exact: true }).click();
  assert.equal(await picker.getByRole('group', { name: 'Headings', exact: true }).getByLabel('Font size', { exact: true }).locator('option').count(), 1);
  await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
  await choose('Sizing configuration');
  await pair(altFont);
  await picker.getByRole('button', { name: 'Advanced', exact: true }).click();
  const head = picker.getByRole('group', { name: 'Headings', exact: true });
  const body = picker.getByRole('group', { name: 'Body & UI', exact: true });
  await head.getByLabel('Weight', { exact: true }).selectOption('700');
  await head.getByLabel('Font size', { exact: true }).selectOption('size-6');
  await head.getByLabel('Line height (multiplier)', { exact: true }).fill('1.1');
  await head.getByLabel('Letter spacing (em)', { exact: true }).fill('-0.025');
  await body.getByLabel('Font size', { exact: true }).selectOption('size-3');
  await body.getByLabel('Line height (multiplier)', { exact: true }).fill('1.6');
  await body.getByLabel('Letter spacing (em)', { exact: true }).fill('0.015');
  await body.getByLabel('Line height (multiplier)', { exact: true }).fill('0.5');
  assert.equal(await picker.getByRole('button', { name: 'Apply', exact: true }).isDisabled(), true);
  await body.getByLabel('Line height (multiplier)', { exact: true }).fill('1.6');
  assert.equal(await picker.getByRole('button', { name: 'Apply', exact: true }).isEnabled(), true);
  assert.equal(await surface.evaluate(n => n.style.getPropertyValue('--preview-heading-size')), '', 'Draft leaves the main preview unchanged');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await picker.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height, overflow: n.scrollWidth > n.clientWidth, width: innerWidth, screen: innerHeight }; });
    assert.ok(geometry.x >= 0 && geometry.right <= geometry.width && geometry.height <= geometry.screen && !geometry.overflow);
    await picker.getByRole('button', { name: 'Reset advanced options', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${artifacts}/advanced-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await apply(); await assertFonts(bodyFont, altFont, 400, 700);
  const bodySize = study.resolvedTokens.find(t => t.name === 'size-3').value;
  const headingSize = study.resolvedTokens.find(t => t.name === 'size-6').value;
  for (const template of ['Landing page', 'Dashboard']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    const styles = await surface.evaluate(n => {
      const panel = [...n.querySelectorAll('[role=tabpanel]')].find(p => !p.hidden);
      const title = getComputedStyle(panel.querySelector('h2')), sub = getComputedStyle(panel.querySelector('h3'));
      const body = getComputedStyle(panel.querySelector('.preview-button'));
      return { title: title.fontSize, sub: sub.fontSize, body: body.fontSize, height: title.lineHeight, tracking: title.letterSpacing };
    });
    assert.equal(styles.title, `${headingSize}px`); assert.equal(styles.sub, `${headingSize}px`); assert.equal(styles.body, `${bodySize}px`);
    assert.ok(Math.abs(parseFloat(styles.height) - headingSize * 1.1) < 0.01);
    assert.ok(Math.abs(parseFloat(styles.tracking) - headingSize * -0.025) < 0.01);
  }
  await typeTile.click(); await picker.getByRole('button', { name: 'Advanced', exact: true }).click();
  assert.equal(await head.getByLabel('Font size', { exact: true }).inputValue(), 'size-6');
  await picker.getByRole('button', { name: 'Reset advanced options', exact: true }).click();
  await picker.press('Escape');
  await assertFonts(bodyFont, altFont, 400, 700);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const save = page.getByRole('dialog', { name: 'Save design', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Advanced study');
  await save.getByRole('button', { name: 'Save design', exact: true }).click();
  await save.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.typography.headings.sizeToken, 'size-6');
  assert.equal(designs[0].document.typography.body.lineHeight, 1.6);
  fonts = []; library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const thumbnail = page.locator('.saved-design-card .design-preview-surface');
  assert.equal(await thumbnail.evaluate(n => n.style.getPropertyValue('--preview-heading-size')), `${headingSize}px`);
  await page.getByRole('button', { name: 'Edit Advanced study', exact: true }).click();
  await assertFonts(bodyFont, altFont, 400, 700);
  await typeTile.click(); await picker.getByRole('button', { name: 'Advanced', exact: true }).click();
  assert.equal(await head.getByLabel('Font size', { exact: true }).inputValue(), 'size-6');
  await picker.getByRole('button', { name: 'Reset advanced options', exact: true }).click();
  await apply(); await assertFonts(bodyFont, altFont);
  assert.equal(await surface.evaluate(n => n.style.getPropertyValue('--preview-heading-size')), '');
  // Advanced also supports two role styles with a single shared font family.
  await typeTile.click();
  await picker.getByLabel('Pair typefaces', { exact: true }).uncheck();
  await picker.getByRole('button', { name: 'Advanced', exact: true }).click();
  await body.getByLabel('Weight', { exact: true }).selectOption('600');
  const sampleWeight = await picker.locator('[data-font-role="headings"]').evaluate(n => getComputedStyle(n).fontWeight);
  assert.equal(sampleWeight, '600');
  await apply(); await assertFonts(bodyFont, bodyFont, 600, 600);
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 0); assert.deepEqual(errors, []);
  console.log(`Advanced typography passed: exact sizing references, role styles, invalid inputs, transactional drafts, responsive layout, snapshots and reset. Artifacts: ${artifacts}`);
} catch (failure) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw failure; }
finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
