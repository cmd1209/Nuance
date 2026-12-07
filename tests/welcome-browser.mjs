// Optional isolated browser checks; API calls use synthetic fixtures only.
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = process.env.NUANCE_ARTIFACTS || '/private/tmp/nuance-welcome-review';
await mkdir(artifacts, { recursive: true });
const temporary = await mkdtemp(join(tmpdir(), 'nuance-welcome-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const browser = await chromium.launch({ executablePath: process.env.NUANCE_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const exceptions = [], reports = [];
async function context() {
  const context = await browser.newContext({ viewport: { width: 1545, height: 980 }, reducedMotion: 'reduce' });
  context.on('page', page => page.on('pageerror', error => exceptions.push(error.message)));
  return context;
}
const home = page => page.getByRole('link', { name: 'Nuance — home' }).click();
const nav = page => page.getByRole('navigation', { name: 'Design exploration' });
async function startDesign(page) {
  if (await page.locator('#designs-edit-panel').isVisible()) return;
  await page.getByRole('tab', { name: 'Explore', exact: true }).click();
  await page.getByRole('button', { name: 'Landing page', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Edit', exact: true }).getAttribute('aria-selected'), 'true');
}

try {
  const guest = await context();
  await guest.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const page = await guest.newPage();
  await page.goto(base);
  await page.getByRole('heading', { name: 'Find your next design direction.' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await nav(page).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'View Design', exact: true }).isDisabled(), true);
  const headingStyles = await page.evaluate(() => {
    const style = selector => { const s = getComputedStyle(document.querySelector(selector)); return [s.fontSize, s.lineHeight, s.fontWeight]; };
    return { h1: style('.nuance-welcome h1'), h2: style('.nuance-welcome h2'), h3: style('.nuance-welcome h3') };
  });
  assert.deepEqual(headingStyles, { h1: ['30px', '36px', '400'], h2: ['20px', '28px', '400'], h3: ['16px', '24px', '500'] });
  assert.equal(await page.locator('.nuance-welcome h3').count(), 4);
  for (const [width, height] of [[1545, 980], [1024, 768], [700, 900], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const geometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      cards: [...document.querySelectorAll('.welcome-card')].map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, overflow: n.scrollWidth > n.clientWidth }; }),
      font: getComputedStyle(document.getElementById('welcome-heading')).fontFamily,
      logo: (() => { const n = document.querySelector('.nuance-wordmark img'); return { complete: n.complete, width: n.naturalWidth }; })(),
    }));
    assert.equal(geometry.overflow, false);
    assert.ok(geometry.cards.every(c => c.width > 0 && !c.overflow));
    assert.match(geometry.font, /Clarity City/);
    assert.ok(geometry.logo.complete && geometry.logo.width > 0);
    reports.push({ width, height, ...geometry });
    if (width === 1545 || width === 390) await page.screenshot({ path: join(artifacts, `welcome-${width}-dark.png`), fullPage: true });
  }
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.screenshot({ path: join(artifacts, 'welcome-390-light.png'), fullPage: true });
  for (const [action, heading] of [['Explore Color', 'Color'], ['Explore Type', 'Type'], ['Explore Form', 'Form']]) {
    await page.getByRole('button', { name: action, exact: true }).click();
    assert.equal(await page.getByRole('heading', { name: heading, exact: true, level: 1 }).isVisible(), true);
    assert.equal(await nav(page).getByRole('button', { name: 'Design', exact: true }).isDisabled(), true);
    const pageTitleStyle = await page.getByRole('heading', { name: heading, exact: true, level: 1 }).evaluate(n => {
      const s = getComputedStyle(n); return [s.fontSize, s.lineHeight, s.fontWeight];
    });
    assert.deepEqual(pageTitleStyle, headingStyles.h1);
    if (heading === 'Form') {
      const groupStyle = await page.locator('.form-group h2').first().evaluate(n => {
        const s = getComputedStyle(n); return [s.fontSize, s.lineHeight, s.fontWeight];
      });
      assert.deepEqual(groupStyle, headingStyles.h2);
    }
    await home(page);
    assert.equal(await page.locator('#welcome-heading').evaluate(n => n === document.activeElement), true);
  }
  await page.setViewportSize({ width: 1545, height: 980 });
  await page.locator('.welcome-card').first().click({ position: { x: 8, y: 8 } });
  await page.locator('[data-composition-id]').first().click();
  await page.getByRole('tab', { name: 'Edit', exact: true }).waitFor();
  await home(page);
  await page.getByRole('button', { name: 'Explore Color', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Edit', exact: true }).getAttribute('aria-selected'), 'true');
  await home(page);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  assert.equal(await page.getByRole('dialog').isVisible(), true);
  await guest.close();

  let env = '';
  try { env = await readFile('.env.local', 'utf8'); } catch { /* Environment may configure Vite. */ }
  const supabaseURL = process.env.VITE_SUPABASE_URL || env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)?.[1];
  assert.ok(supabaseURL, 'Configure Vite with Supabase; every external request is intercepted.');
  const project = new URL(supabaseURL).hostname.split('.')[0];
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'welcome-test@example.com', app_metadata: {}, user_metadata: { display_name: 'Welcome test' }, identities: [], created_at: new Date().toISOString() };
  const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
  const signed = await context();
  await signed.addInitScript(({ project, token, user }) => location.protocol.startsWith("http") && localStorage.setItem(`sb-${project}-auth-token`, JSON.stringify({ access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })), { project, token, user });
  const composition = domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[0]));
  const study = domain.createSizingStudy('22222222-2222-4222-8222-222222222222', 'Sizing example', domain.createSizingConfiguration());
  const font = domain.TYPEFACES[0];
  let savedDesigns = [], failDesignSave = false;
  let colors = [], fonts = [], forms = [], failForms = false, releaseForm;
  await signed.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === new URL(base).origin) return route.continue();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const reply = (data, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(data) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/user')) return reply(user);
    if (url.pathname.endsWith('/profiles')) return reply([{ id: user.id, display_name: 'Welcome test' }]);
    if (url.pathname.endsWith('/designs')) {
      const id = url.searchParams.get('id')?.replace(/^eq\./, '');
      if (request.method() === 'POST' || request.method() === 'PATCH') {
        const body = request.postDataJSON();
        if (failDesignSave) return reply({ message: 'Test design save failure' }, 500);
        if (request.method() === 'POST' && savedDesigns.length >= 4) return reply({ message: 'Four designs maximum' }, 400);
        const row = { id: body.id || id, document: body.document, updated_at: new Date().toISOString() };
        savedDesigns = [row, ...savedDesigns.filter(item => item.id !== row.id)];
        return reply(row);
      }
      if (request.method() === 'DELETE') { savedDesigns = savedDesigns.filter(item => item.id !== id); return reply(null); }
      return reply(savedDesigns);
    }
    if (url.pathname.endsWith('/compositions')) return reply(colors);
    if (url.pathname.endsWith('/form_studies')) {
      if (releaseForm) { const wait = releaseForm; releaseForm = undefined; await wait; }
      return failForms ? reply({ message: 'Test Form load failure' }, 500) : reply(forms);
    }
    if (url.pathname.endsWith('/typeface_favorites')) {
      if (request.method() === 'POST') { const row = { ...request.postDataJSON(), updated_at: new Date().toISOString() }; fonts = [row]; return reply(row); }
      if (request.method() === 'DELETE') { fonts = []; return reply(null); }
      return reply(fonts);
    }
    if (url.pathname.includes('/storage/')) return reply({ message: 'No avatar' }, 404);
    return route.abort();
  });
  const accountPage = await signed.newPage();
  for (let mask = 0; mask < 8; mask++) {
    colors = mask & 1 ? [{ id: composition.id, owner_id: user.id, document: composition, updated_at: new Date().toISOString() }] : [];
    fonts = mask & 2 ? [{ font_id: font.id, source: font.source, registry_version: domain.TYPEFACE_REGISTRY_VERSION, updated_at: new Date().toISOString() }] : [];
    forms = mask & 4 ? [{ id: study.id, setting: 'sizing', document: study, updated_at: new Date().toISOString() }] : [];
    await accountPage.goto(base);
    await accountPage.getByRole('button', { name: /Open account for/ }).waitFor();
    await accountPage.waitForFunction(() => document.querySelector('.nuance-header .account-button')?.textContent.trim() === 'W');
    // Wait for all three mocked library responses and React's effects to settle.
    await accountPage.getByRole('button', { name: 'Explore Form', exact: true }).click();
    await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
    await accountPage.locator('#form-saved-panel[aria-busy="false"]').waitFor();
    await home(accountPage);
    assert.equal(await accountPage.getByRole('heading', { name: mask ? 'Let’s pick up where you left off.' : 'Find your next design direction.' }).isVisible(), true);
    if (mask === 7) await accountPage.screenshot({ path: join(artifacts, 'welcome-returning-desktop.png'), fullPage: true });
    const disabled = await accountPage.getByRole('button', { name: 'View Design', exact: true }).isDisabled();
    assert.equal(disabled, mask !== 7, `saved ingredient mask ${mask}`);
  }
  await accountPage.getByRole('button', { name: 'View Design', exact: true }).click();
  assert.equal(await accountPage.getByRole('tab', { name: 'Edit', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await accountPage.getByRole('tab', { name: 'Landing page', exact: true }).getAttribute('aria-selected'), 'true');
  await startDesign(accountPage);
  await accountPage.getByRole('button', { name: 'Sizing configuration', exact: true }).click();
  await accountPage.getByRole('button', { name: 'Sizing example', exact: true }).waitFor();
  await accountPage.getByRole('dialog').press('Escape');
  await accountPage.getByRole('button', { name: 'Typeface', exact: true }).click();
  assert.equal(await accountPage.getByRole('button', { name: font.family, exact: true }).isVisible(), true);
  await accountPage.getByRole('dialog').press('Escape');
  const singleLibrary = { colors, fonts, forms };
  colors = domain.WADA_PALETTES.slice(0, 8).map(palette => {
    const document = domain.editorComposition(domain.historicalComposition(palette));
    return { id: document.id, owner_id: user.id, document, updated_at: new Date().toISOString() };
  });
  fonts = domain.TYPEFACES.slice(0, 8).map(typeface => ({ font_id: typeface.id, source: typeface.source, registry_version: domain.TYPEFACE_REGISTRY_VERSION, updated_at: new Date().toISOString() }));
  const secondStudy = domain.createSizingStudy('33333333-3333-4333-8333-333333333333', 'A longer saved sizing study name for layout review', { ...domain.createSizingConfiguration(), maxSize: 72, steps: 8, precision: 2 });
  forms = [...forms, { id: secondStudy.id, setting: 'sizing', document: secondStudy, updated_at: new Date().toISOString() }];
  await accountPage.reload();
  await accountPage.waitForFunction(() => !document.querySelector('[aria-label="View Design"]').disabled);
  await accountPage.getByRole('button', { name: 'View Design', exact: true }).click();
  await startDesign(accountPage);
  const design = accountPage.locator('.designs-ingredients');
  const colorChoices = design.getByRole('button', { name: 'Color palette', exact: true });
  const typeChoices = design.getByRole('button', { name: 'Typeface', exact: true });
  const sizingChoices = design.getByRole('button', { name: 'Sizing configuration', exact: true });
  assert.equal(await design.locator('.design-ingredient-tile').count(), 7);
  assert.equal(await design.getByRole('combobox').count(), 0);
  assert.equal(await accountPage.locator('.designs-ingredients [draggable]').count(), 0);
  const chooser = accountPage.locator('.design-ingredient-dialog');
  async function choose(control, index) {
    await control.click();
    if (await chooser.locator('.design-color-controls').count()) {
      const palette = chooser.getByLabel('Palette', { exact: true });
      const id = await palette.locator('option').nth(index + 1).getAttribute('value');
      await palette.selectOption(id);
      await chooser.getByRole('button', { name: 'Apply', exact: true }).click();
    } else await chooser.locator('[data-ingredient-option]').nth(index).click();
    await chooser.waitFor({ state: 'detached' });
  }
  await colorChoices.click();
  assert.equal(await chooser.getByLabel('Palette', { exact: true }).locator('option').count(), 9);
  await accountPage.screenshot({ path: join(artifacts, 'design-palette-modal.png'), fullPage: true });
  await chooser.press('Escape');
  assert.ok(await colorChoices.evaluate(n => n === document.activeElement));
  await choose(colorChoices, 0);
  const firstPreviewBackground = await accountPage.locator('.designs-preview-panel .design-preview-surface').evaluate(n => n.style.getPropertyValue('--preview-bg'));
  await choose(colorChoices, 1);
  assert.notEqual(await accountPage.locator('.designs-preview-panel .design-preview-surface').evaluate(n => n.style.getPropertyValue('--preview-bg')), firstPreviewBackground);
  await colorChoices.press('Enter');
  await chooser.getByLabel('Palette', { exact: true }).selectOption(colors[2].id);
  await chooser.getByRole('button', { name: 'Apply', exact: true }).press('Enter');
  assert.equal(await colorChoices.getAttribute('data-value'), colors[2].id);
  await typeChoices.press('Space');
  await accountPage.keyboard.press('Tab');
  await accountPage.keyboard.press('Enter');
  assert.equal(await typeChoices.getAttribute('data-value'), domain.TYPEFACES[1].id);
  await typeChoices.press('Enter');
  await accountPage.keyboard.press('Tab');
  await chooser.press('Escape');
  assert.equal(await typeChoices.getAttribute('data-value'), domain.TYPEFACES[1].id, 'Escape leaves the selection unchanged');
  await typeChoices.press('Enter');
  assert.ok(await chooser.locator('[aria-pressed="true"]').evaluate(n => n === document.activeElement), 'Reopening focuses the selected item');
  for (let index = 0; index < 15; index++) await accountPage.keyboard.press('Tab');
  assert.ok(await chooser.evaluate(n => n.contains(document.activeElement)), 'Keyboard focus stays in the modal');
  await chooser.press('Escape');
  await colorChoices.click();
  await accountPage.mouse.click(5, 5);
  await chooser.waitFor({ state: 'detached' });
  await design.getByRole('button', { name: 'Spacing configuration', exact: true }).click();
  await chooser.getByText('No saved spacing configurations yet.', { exact: true }).waitFor();
  await chooser.getByRole('button', { name: 'Edit saved Form components', exact: true }).waitFor();
  await chooser.press('Escape');
  await choose(sizingChoices, 0);
  const firstPreviewGap = await accountPage.locator('.designs-preview-panel .design-preview-surface').evaluate(n => n.style.getPropertyValue('--preview-gap'));
  await choose(sizingChoices, 1);
  assert.notEqual(await accountPage.locator('.designs-preview-panel .design-preview-surface').evaluate(n => n.style.getPropertyValue('--preview-gap')), firstPreviewGap);
  await nav(accountPage).getByRole('button', { name: 'Color', exact: true }).click();
  await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).click();
  await startDesign(accountPage);
  assert.equal(await colorChoices.getAttribute('data-value'), colors[2].id);
  assert.equal(await typeChoices.getAttribute('data-value'), domain.TYPEFACES[1].id);
  assert.equal(await sizingChoices.getAttribute('data-value'), secondStudy.id);
  const previewSurface = accountPage.locator('.designs-preview-panel .design-preview-surface');
  const selectedIds = await design.locator('.design-ingredient-tile').evaluateAll(nodes => nodes.map(n => n.dataset.value));
  await accountPage.waitForFunction(() => document.querySelector('.designs-preview-panel .design-preview-surface')?.dataset.fontStatus === 'loaded');
  const previewFont = await accountPage.locator('.preview-hero-title').evaluate(n => getComputedStyle(n).fontFamily);
  assert.ok(previewFont.includes(domain.TYPEFACES[1].loading.family));
  const selectedStyle = await previewSurface.getAttribute('style');
  await accountPage.getByRole('tab', { name: 'Dashboard', exact: true }).click();
  assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
  assert.equal(await previewSurface.getAttribute('style'), selectedStyle);
  assert.deepEqual(await design.locator('.design-ingredient-tile').evaluateAll(nodes => nodes.map(n => n.dataset.value)), selectedIds);
  await accountPage.screenshot({ path: join(artifacts, 'design-dashboard-desktop.png'), fullPage: true });
  await accountPage.getByRole('tab', { name: 'Landing page', exact: true }).click();
  assert.equal(await previewSurface.getAttribute('data-template'), 'landing');


  for (const width of [1545, 1024, 700, 390, 320]) {
    await accountPage.setViewportSize({ width, height: 1000 });
    if (width <= 1024) await accountPage.getByRole('tab', { name: 'Choose', exact: true }).click();
    const geometry = await accountPage.locator('.designs-workspace').evaluate(root => {
      const tiles = [...root.querySelectorAll('.design-ingredient-tile')].map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, bottom: r.bottom, width: r.width, overflow: n.scrollWidth > n.clientWidth }; });
      const preview = root.querySelector('.designs-preview-panel').getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, color: tiles[0], type: tiles[1], sizing: tiles[2], spacing: tiles[3], preview: { x: preview.x }, tiles };
    });
    assert.equal(geometry.overflow, false);
    assert.ok(geometry.tiles.every(tile => !tile.overflow && tile.width >= 44));
    assert.equal(geometry.color.y, geometry.type.y);
    assert.equal(geometry.type.y, geometry.sizing.y);
    assert.ok(geometry.spacing.y >= geometry.color.bottom);
    if (width > 1024) {
      assert.ok(geometry.preview.x > geometry.color.x);
      assert.equal(await accountPage.locator('.designs-preview-panel').evaluate(n => getComputedStyle(n).position), 'sticky');
    } else {
      if (width === 390) await accountPage.screenshot({ path: join(artifacts, 'design-choose-icons-phone.png'), fullPage: true });
      assert.equal(await accountPage.locator('.designs-preview-panel').isVisible(), false);
      if (width <= 390) {
        for (const control of [colorChoices, typeChoices]) {
          await control.click();
          const modalGeometry = await chooser.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height, overflow: n.scrollWidth > n.clientWidth, width: innerWidth, screenHeight: innerHeight }; });
          assert.ok(modalGeometry.x >= 0 && modalGeometry.right <= modalGeometry.width && modalGeometry.height <= modalGeometry.screenHeight && !modalGeometry.overflow);
          await accountPage.screenshot({ path: join(artifacts, `design-ingredient-modal-${width}-${await control.getAttribute('aria-label')}.png`) });
          await chooser.press('Escape');
          assert.ok(await control.evaluate(n => n === document.activeElement));
        }
      }
      await accountPage.getByRole('tab', { name: 'Preview', exact: true }).click();
      assert.equal(await accountPage.locator('.designs-preview-panel').isVisible(), true);
      assert.ok(await accountPage.evaluate(() => {
        const heading = document.getElementById('designs-heading').parentElement.getBoundingClientRect();
        const tabs = document.querySelector('.designs-workspace__tabs').getBoundingClientRect();
        return tabs.top >= heading.bottom - 1;
      }), 'Workspace tabs remain below the shared heading when its tabs wrap');
      assert.equal(await design.isVisible(), false);
      assert.deepEqual(await design.locator('.design-ingredient-tile').evaluateAll(nodes => nodes.map(n => n.dataset.value)), selectedIds);
    }
    assert.equal(await accountPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    if ([1545, 390].includes(width)) await accountPage.screenshot({ path: join(artifacts, `design-${width}-dark.png`), fullPage: true });
    await accountPage.getByRole('tab', { name: 'Dashboard', exact: true }).click();
    assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
    assert.equal(await accountPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    if (width === 390) {
      await accountPage.getByRole('tab', { name: 'Choose', exact: true }).click();
      await accountPage.getByRole('tab', { name: 'Preview', exact: true }).click();
      assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
    }
    if (width === 390) await accountPage.screenshot({ path: join(artifacts, 'design-dashboard-phone.png'), fullPage: true });
    await accountPage.getByRole('tab', { name: 'Landing page', exact: true }).click();
  }
  await accountPage.getByRole('button', { name: 'Switch to light theme' }).click();
  await accountPage.screenshot({ path: join(artifacts, 'design-320-light.png'), fullPage: true });
  await accountPage.setViewportSize({ width: 1545, height: 700 });
  assert.equal(await accountPage.locator('.designs-preview-panel').evaluate(n => getComputedStyle(n).position), 'static');
  await accountPage.setViewportSize({ width: 1545, height: 1000 });
  await accountPage.evaluate(() => window.scrollTo(0, 0));
  await colorChoices.click();
  await accountPage.getByRole('dialog').getByRole('button', { name: 'Edit saved colors', exact: true }).click();
  assert.equal(await accountPage.getByRole('tab', { name: 'Saved', exact: true }).getAttribute('aria-selected'), 'true');
  for (const [label, section] of [['Edit saved typefaces', 'Type'], ['Edit saved Form components', 'Form']]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).click();
  await startDesign(accountPage);
      await design.getByRole('button', { name: label === 'Edit saved typefaces' ? 'Typeface' : 'Sizing configuration', exact: true }).click();
      await accountPage.getByRole('dialog').getByRole('button', { name: label, exact: true }).click();
      assert.equal(await accountPage.getByRole('heading', { name: section, level: 1, exact: true }).isVisible(), true);
      assert.equal(await accountPage.getByRole('tab', { name: 'Saved', exact: true }).getAttribute('aria-selected'), 'true');
      await accountPage.getByRole('tab', { name: 'Explore', exact: true }).click();
    }
  }
  ({ colors, fonts, forms } = singleLibrary);
  await accountPage.reload();
  await accountPage.waitForFunction(() => !document.querySelector('[aria-label="View Design"]').disabled);
  await accountPage.getByRole('button', { name: 'View Design', exact: true }).click();
  await startDesign(accountPage);
  await choose(accountPage.getByRole('button', { name: 'Typeface', exact: true }), 0);
  await nav(accountPage).getByRole('button', { name: 'Type', exact: true }).click();
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  const confirmations = [];
  accountPage.on('dialog', dialog => { confirmations.push(dialog.message()); return dialog.accept(); });
  await accountPage.getByRole('button', { name: `Delete ${font.family}`, exact: true }).click();
  await accountPage.getByText('0 / 8 saved', { exact: true }).waitFor();
  assert.equal(await accountPage.locator('.designs-ingredients .design-ingredient-tile').count(), 6);
  assert.equal(await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).isDisabled(), true);
  await accountPage.getByRole('tab', { name: 'Explore', exact: true }).click();
  await accountPage.getByRole('button', { name: `Preview ${font.family}`, exact: true }).click();
  await accountPage.getByRole('button', { name: 'Save typeface', exact: true }).click();
  await accountPage.getByText('Typeface saved to your account.', { exact: true }).waitFor();
  assert.equal(await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).isEnabled(), true);
  await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).click();
  await startDesign(accountPage);
  assert.equal(await accountPage.getByRole('button', { name: 'Typeface', exact: true }).getAttribute('data-value'), '');
  await home(accountPage);
  let resolveForm;
  releaseForm = new Promise(resolve => { resolveForm = resolve; });
  await accountPage.reload();
  await accountPage.getByRole('button', { name: /Open account for/ }).waitFor();
  assert.equal(await accountPage.getByRole('button', { name: 'View Design', exact: true }).isDisabled(), true);
  resolveForm();
  await accountPage.getByRole('button', { name: 'View Design', exact: true }).waitFor();
  await accountPage.waitForFunction(() => !document.querySelector('[aria-label="View Design"]').disabled);
  failForms = true;
  await accountPage.reload();
  await accountPage.getByRole('button', { name: 'Explore Form', exact: true }).click();
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  await accountPage.getByRole('alert').getByText('Test Form load failure', { exact: false }).waitFor();
  assert.equal(await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).isDisabled(), true);
  failForms = false;
  await accountPage.getByRole('button', { name: 'Try again', exact: true }).click();
  await accountPage.waitForFunction(() => !document.querySelector('.nuance-navigation button:last-child').disabled);
  // Four saved snapshots remain usable independently of their ingredient libraries.
  await nav(accountPage).getByRole('button', { name: 'Design', exact: true }).click();
  await startDesign(accountPage);
  await choose(colorChoices, 0);
  await choose(typeChoices, 0);
  await choose(sizingChoices, 0);
  await accountPage.getByRole('tab', { name: 'Dashboard', exact: true }).click();
  async function saveNamed(name, copy = false) {
    await accountPage.getByRole('button', { name: 'Save design', exact: true }).click();
    const modal = accountPage.getByRole('dialog', { name: 'Save design', exact: true });
    await modal.getByLabel('Name', { exact: true }).fill(name);
    if (copy) await modal.getByLabel('Save as a new design').check();
    await modal.getByRole('button', { name: copy || savedDesigns.length === 0 ? 'Save design' : 'Update design', exact: true }).click();
    await modal.waitFor({ state: 'detached' });
  }
  failDesignSave = true;
  await accountPage.getByRole('button', { name: 'Save design', exact: true }).click();
  const failedSave = accountPage.getByRole('dialog', { name: 'Save design', exact: true });
  await failedSave.getByRole('button', { name: 'Save design', exact: true }).click();
  await failedSave.getByRole('alert').getByText('Test design save failure', { exact: false }).waitFor();
  assert.equal(savedDesigns.length, 0);
  failDesignSave = false;
  await failedSave.getByRole('button', { name: 'Cancel', exact: true }).click();
  await saveNamed('First design');
  assert.equal(savedDesigns.length, 1);
  const first = structuredClone(savedDesigns[0]);
  assert.equal(first.document.template, 'dashboard');
  await saveNamed('Second design', true);
  await saveNamed('Third design', true);
  await saveNamed('Fourth design', true);
  assert.equal(savedDesigns.length, 4);
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  await accountPage.getByText('4 / 4 saved', { exact: true }).waitFor();
  assert.equal(await accountPage.getByRole('button', { name: /^Edit .*design$/ }).count(), 4);
  const savedCards = accountPage.locator('#designs-saved-panel .saved-design-card');
  assert.equal(await savedCards.count(), 4);
  for (const card of await savedCards.all()) {
    assert.equal(await card.getByRole('img', { name: /^Color:/ }).count(), 1);
    assert.equal(await card.getByRole('img', { name: /^Type:/ }).count(), 1);
    assert.equal(await card.getByRole('img', { name: /^Sizing:/ }).count(), 1);
    assert.equal(await card.getByRole('img', { name: /^Spacing:|^Radii:/ }).count(), 0);
  }
  const previewIds = await accountPage.locator('[id^="design-template-"]').evaluateAll(nodes => nodes.map(n => n.id));
  assert.equal(new Set(previewIds).size, previewIds.length, 'Saved thumbnails have no duplicate template IDs');
  await accountPage.screenshot({ path: join(artifacts, 'design-saved-tabs.png'), fullPage: true });
  for (const width of [390, 320]) {
    await accountPage.setViewportSize({ width, height: 900 });
    assert.equal(await accountPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.ok(await savedCards.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth)));
    await accountPage.screenshot({ path: join(artifacts, `design-saved-cards-${width}.png`), fullPage: true });
  }
  await accountPage.setViewportSize({ width: 1545, height: 1000 });
  await accountPage.getByRole('button', { name: 'Open design Fourth design', exact: true }).click();
  assert.equal(await accountPage.getByRole('tab', { name: 'Edit', exact: true }).getAttribute('aria-selected'), 'true');
  await accountPage.getByRole('tab', { name: 'Edit', exact: true }).click();
  await accountPage.getByRole('tab', { name: 'Landing page', exact: true }).click();
  await saveNamed('Fourth updated');
  assert.equal(savedDesigns.length, 4);
  assert.equal(savedDesigns[0].document.template, 'landing');
  await accountPage.getByRole('button', { name: 'Rename design', exact: true }).click();
  const rename = accountPage.getByRole('dialog', { name: 'Rename design', exact: true });
  await rename.getByLabel('Name', { exact: true }).fill('Fourth renamed');
  await rename.getByRole('button', { name: 'Rename design', exact: true }).click();
  await rename.waitFor({ state: 'detached' });
  assert.equal(savedDesigns[0].document.name, 'Fourth renamed');
  const confirmationCount = confirmations.length;
  await accountPage.getByRole('button', { name: 'New design', exact: true }).click();
  assert.equal(confirmations.length, confirmationCount, 'A saved clean design should not prompt to discard changes');
  await choose(colorChoices, 0); await choose(typeChoices, 0); await choose(sizingChoices, 0);
  assert.equal(await accountPage.getByRole('button', { name: 'Save design', exact: true }).isDisabled(), true);
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  await accountPage.getByRole('button', { name: 'Edit First design', exact: true }).click();
  assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
  assert.equal(await colorChoices.getAttribute('data-value'), first.document.color.id);
  await accountPage.getByRole('button', { name: 'Delete design', exact: true }).click();
  await accountPage.getByText('3 / 4 saved', { exact: true }).waitFor();
  assert.equal(await accountPage.getByRole('tab', { name: 'Edit', exact: true }).count(), 0);
  await startDesign(accountPage);
  await choose(colorChoices, 0); await choose(typeChoices, 0); await choose(sizingChoices, 0);
  await accountPage.getByRole('button', { name: 'Save design', exact: true }).click();
  const saveNew = accountPage.getByRole('dialog', { name: 'Save design', exact: true });
  await saveNew.getByLabel('Name', { exact: true }).fill('Replacement');
  await saveNew.getByRole('button', { name: 'Save design', exact: true }).click();
  await saveNew.waitFor({ state: 'detached' });
  assert.equal(savedDesigns.length, 4);
  // Reload after deleting every original ingredient; saved snapshots still open.
  colors = []; fonts = []; forms = [];
  await accountPage.reload();
  await accountPage.waitForFunction(() => !document.querySelector('[aria-label="View Design"]').disabled);
  await accountPage.getByRole('button', { name: 'View Design', exact: true }).click();
  await startDesign(accountPage);
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  await accountPage.getByRole('button', { name: 'Edit Second design', exact: true }).click();
  assert.equal(await colorChoices.getAttribute('data-value'), first.document.color.id);
  assert.equal(await typeChoices.getAttribute('data-value'), first.document.typeface.fontId);
  assert.equal(await sizingChoices.getAttribute('data-value'), first.document.forms[0].id);
  assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
  assert.equal(await accountPage.getByRole('button', { name: 'Save design', exact: true }).isEnabled(), true);
  assert.equal(await accountPage.getByRole('heading', { name: 'Preview', exact: true }).count(), 0);
  const controlsBelow = await accountPage.evaluate(() => {
    const surface = document.querySelector('.designs-preview-panel .design-preview-surface').getBoundingClientRect();
    const controls = document.querySelector('.design-preview__toolbar').getBoundingClientRect();
    const save = document.querySelector('[aria-label="Save design"]').getBoundingClientRect();
    return controls.top >= surface.bottom && save.top >= surface.bottom;
  });
  assert.ok(controlsBelow, 'All design controls belong below the preview');
  await accountPage.getByRole('tab', { name: 'Saved', exact: true }).click();
  await accountPage.getByRole('tab', { name: 'Edit', exact: true }).click();
  assert.equal(await previewSurface.getAttribute('data-template'), 'dashboard');
  await accountPage.screenshot({ path: join(artifacts, 'saved-design-desktop.png'), fullPage: true });
  await accountPage.setViewportSize({ width: 390, height: 844 });
  assert.equal(await accountPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await accountPage.getByRole('tab', { name: 'Preview', exact: true }).click();
  await accountPage.getByRole('button', { name: 'Save design', exact: true }).scrollIntoViewIfNeeded();
  await accountPage.screenshot({ path: join(artifacts, 'saved-design-phone.png'), fullPage: true });
  await signed.close();
  assert.deepEqual(exceptions, []);
  await writeFile(join(artifacts, 'report.json'), JSON.stringify({ layouts: reports, ingredientCombinations: 8, saveDeleteAndLoadingErrors: 'passed', savedDesigns: 'four-slot save/update/rename/delete, errors and orphaned snapshots passed', exceptions }, null, 2));
  console.log(`Welcome checks passed: 5 viewport sizes, both themes, home/editor continuity, 8 ingredient combinations, live save/delete, four saved designs, loading and retry. Artifacts: ${artifacts}`);
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
