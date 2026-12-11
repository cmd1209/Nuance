// Run with NUANCE_ALIAS_TOOL=radii or borders to exercise either tool through the same shared workflow.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-type-pairing-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-type-pairing-review';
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
    await dialog.locator('[data-palette-option]').nth(index).click();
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
  await choose('Color palette'); await choose('Size & Space configuration');
  await choose('Typeface');
  assert.equal(await picker.count(), 0, 'Single-font choices still close immediately');
  await assertFonts(bodyFont, bodyFont);
  await pair(headFont);
  await assertFonts(bodyFont, bodyFont);
  assert.ok(await picker.isVisible());
  assert.equal(await picker.getByRole('button', { name: 'Apply', exact: true }).isEnabled(), true);
  await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
  await assertFonts(bodyFont, bodyFont);
  assert.equal(await typeTile.getAttribute('data-pairing'), 'false');
  await pair(headFont, altFont);
  await picker.press('Escape');
  await assertFonts(bodyFont, bodyFont);
  await pair(headFont, altFont);
  const headingCard = picker.getByRole('button', { name: headFont.family, exact: true });
  const bodyCard = picker.getByRole('button', { name: altFont.family, exact: true });
  for (const role of ['Headings', 'Body & UI']) {
    await picker.getByRole('button', { name: new RegExp(`^${role}`) }).click();
    assert.equal(await headingCard.locator('.design-type-assignment').textContent(), 'Headings');
    assert.equal(await bodyCard.locator('.design-type-assignment').textContent(), 'Body & UI');
    assert.equal(await headingCard.getAttribute('aria-description'), 'Assigned to Headings');
    assert.equal(await bodyCard.getAttribute('aria-description'), 'Assigned to Body & UI');
  }
  await bodyCard.click();
  await picker.getByRole('button', { name: /^Headings/ }).click();
  await bodyCard.click();
  assert.equal(await bodyCard.locator('.design-type-assignment').textContent(), 'Headings · Body & UI');
  assert.equal(await headingCard.locator('.design-type-assignment').count(), 0);
  await headingCard.click();
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await picker.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height, overflow: n.scrollWidth > n.clientWidth, width: innerWidth, screen: innerHeight }; });
    assert.ok(geometry.x >= 0 && geometry.right <= geometry.width && geometry.height <= geometry.screen && !geometry.overflow);
    await page.screenshot({ path: `${artifacts}/pairing-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await apply(); await assertFonts(altFont, headFont);
  await typeTile.click();
  await picker.getByLabel('Pair typefaces', { exact: true }).uncheck();
  await picker.getByRole('button', { name: bodyFont.family, exact: true }).click();
  assert.ok(await picker.isVisible(), 'Turning pairing off remains a draft until Apply');
  await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
  await assertFonts(altFont, headFont);
  await typeTile.click();
  await picker.getByLabel('Pair typefaces', { exact: true }).uncheck();
  await picker.getByRole('button', { name: bodyFont.family, exact: true }).click();
  await apply(); await assertFonts(bodyFont, bodyFont);
  await pair(headFont); await apply(); await assertFonts(bodyFont, headFont);
  await nav.getByRole('button', { name: 'Type', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: `Delete ${headFont.family}`, exact: true }).click();
  await page.getByText('Typeface deleted.', { exact: true }).waitFor();
  await nav.getByRole('button', { name: 'Design', exact: true }).click();
  await page.getByRole('alert').getByText(/Choose both a heading font and a body font/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Save design', exact: true }).isDisabled(), true);
  await typeTile.click();
  assert.equal(await picker.getByRole('button', { name: 'Apply', exact: true }).isDisabled(), true);
  await picker.getByRole('button', { name: altFont.family, exact: true }).click();
  await apply();
  for (const template of ['Landing page', 'Dashboard']) {
    await page.getByRole('tab', { name: template, exact: true }).click();
    await assertFonts(bodyFont, altFont);
    await page.screenshot({ path: `${artifacts}/${template}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const save = page.getByRole('dialog', { name: 'Save design', exact: true });
  await save.getByLabel('Name', { exact: true }).fill('Paired study');
  await save.getByRole('button', { name: 'Save design', exact: true }).click();
  await save.waitFor({ state: 'detached' });
  assert.equal(designs[0].document.typeface.fontId, bodyFont.id);
  assert.equal(designs[0].document.headingTypeface.fontId, altFont.id);
  fonts = []; library = [];
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  const card = page.locator('.saved-design-card');
  assert.match(await card.getByRole('img', { name: /^Type:/ }).getAttribute('aria-label'), /Body & UI: Manrope.*Headings: Inter/);
  assert.equal(await card.locator('.design-preview-surface').getAttribute('data-heading-font-id'), altFont.id);
  await page.screenshot({ path: `${artifacts}/saved-pair.png`, fullPage: true });
  await page.getByRole('button', { name: 'Open design Paired study', exact: true }).click();
  await assertFonts(bodyFont, altFont);
  await typeTile.click();
  assert.equal(await picker.getByLabel('Pair typefaces', { exact: true }).isChecked(), true);
  await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
  // The same family can retain different saved weights for the two roles.
  designs[0].document = { ...designs[0].document, typeface: { ...domain.selectTypeface(altFont.id), fontWeight: 400 }, headingTypeface: { ...domain.selectTypeface(altFont.id), fontWeight: 700 } };
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Paired study', exact: true }).click();
  await assertFonts(altFont, altFont, 400, 700);
  await typeTile.click(); await apply();
  await assertFonts(altFont, altFont, 400, 700);
  delete designs[0].document.headingTypeface;
  await page.reload();
  await page.getByRole('button', { name: 'View Design', exact: true }).click();
  await page.getByRole('tab', { name: 'Saved', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Paired study', exact: true }).click();
  await assertFonts(altFont, altFont);
  await typeTile.click();
  assert.equal(await picker.getByLabel('Pair typefaces', { exact: true }).isChecked(), false);
  await picker.press('Escape');
  await page.getByRole('button', { name: /Open account for/ }).click();
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.getByRole('button', { name: 'View Design', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'View Design', exact: true }).isDisabled(), true);
  assert.equal(await page.locator('.designs-ingredients button[aria-label="Typeface"]').getAttribute('data-pairing'), 'false');
  assert.equal(await page.locator('.designs-ingredients button[aria-label="Typeface"]').getAttribute('data-heading-value'), '');
  assert.equal(colorWrites, 0); assert.equal(typeWrites, 1); assert.deepEqual(errors, []);
  console.log(`Type pairing passed: transactional roles, Cancel/Escape, single-font mode, source deletion, templates, snapshots, separate weights, legacy documents and sign-out. Artifacts: ${artifacts}`);
} catch (failure) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw failure; }
finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
