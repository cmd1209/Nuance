// Local-only UI checks: every external request is intercepted, with no account session.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-spectrum-review';
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce', hasTouch: true });
const page = await context.newPage();
await page.addInitScript(() => {
  window.__hexCopies = [];
  window.__clipboardShouldFail = false;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async hex => {
    if (window.__clipboardShouldFail) throw new Error('Clipboard unavailable');
    window.__hexCopies.push(hex);
  } } });
});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin
  ? route.continue() : route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
const originalHexes = () => page.locator('#color-edit-panel .color-region').evaluateAll(nodes => nodes.map(n => n.dataset.hex));
try {
  await page.goto(base);
  await page.getByRole('button', { name: 'Explore Color', exact: true }).click();
  await page.locator('[data-composition-id]').first().click();
  const toggle = page.getByRole('button', { name: 'Advanced', exact: true });
  const spectrum = page.getByRole('region', { name: 'Extended palette', exact: true });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await spectrum.count(), 0);
  const original = await originalHexes();
  await toggle.click();
  assert.equal(await spectrum.isVisible(), true);
  assert.equal(await spectrum.locator('.color-spectrum__family').count(), original.length);
  assert.equal(await spectrum.locator('.color-spectrum__shade').count(), original.length * 11);
  assert.deepEqual(await spectrum.locator('.color-spectrum__original').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label').match(/#[0-9A-F]{6}/)[0])), original);
  assert.deepEqual(await spectrum.locator('[data-original="true"]').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label').match(/#[0-9A-F]{6}/)[0])), original);
  const shade = spectrum.locator('.color-spectrum__shade').nth(5);
  await shade.hover();
  const popover = spectrum.locator('.color-spectrum__preview');
  await popover.waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => window.__hexCopies.length), 0, 'Hover never writes to the clipboard');
  assert.equal(await popover.locator('.color-spectrum__preview-color').evaluate(n => n.getBoundingClientRect().height), 112);
  const hoveredHex = (await shade.getAttribute('aria-label')).match(/#[0-9A-F]{6}/)[0];
  await shade.click();
  await popover.getByRole('status').getByText('Copied', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.__hexCopies.at(-1)), hoveredHex);
  await popover.getByRole('button', { name: `Copy ${hoveredHex}`, exact: true }).click();
  assert.equal(await page.evaluate(() => window.__hexCopies.length), 2);
  await page.evaluate(() => { window.__clipboardShouldFail = true; });
  await popover.getByRole('button', { name: `Copy ${hoveredHex}`, exact: true }).click();
  await popover.getByRole('status').getByText(/Couldn’t copy/).waitFor();
  await page.evaluate(() => { window.__clipboardShouldFail = false; });
  await popover.getByRole('button', { name: `Copy ${hoveredHex}`, exact: true }).press('Escape');
  assert.equal(await popover.count(), 0);
  await shade.tap();
  await popover.getByRole('status').getByText('Copied', { exact: true }).waitFor();
  assert.equal(await spectrum.locator('.color-spectrum__readout').count(), 0);
  assert.equal(await spectrum.locator('.color-spectrum__shade:focus').count(), 1);
  assert.deepEqual(await originalHexes(), original);
  const originalOutlines = await spectrum.locator('[data-original="true"] .color-spectrum__chip').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).outlineStyle));
  assert.ok(originalOutlines.every(style => style === 'solid'));
  for (const width of [1280, 700, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await spectrum.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await spectrum.locator('.color-spectrum__shade').nth(10).hover();
    const popupBounds = await popover.boundingBox();
    assert.ok(popupBounds.x >= 0 && popupBounds.x + popupBounds.width <= width && popupBounds.y >= 0, `${width}: preview stays on screen`);
    const targets = await spectrum.locator('.color-spectrum__shade').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return [r.width, r.height]; }));
    assert.ok(targets.every(([w, h]) => w >= 44 && h >= 44), `${width}: shade targets stay accessible`);
    await page.screenshot({ path: `${artifacts}/spectrum-${width}-dark.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Switch to light theme', exact: true }).click();
  await page.screenshot({ path: `${artifacts}/spectrum-320-light.png`, fullPage: true });
  // Growing the palette extends the spectrum, without adding shades to its original color slots.
  while (await page.locator('#color-edit-panel .color-region').count() < 6) await page.getByRole('button', { name: 'Add color', exact: true }).click();
  assert.equal(await spectrum.locator('.color-spectrum__family').count(), 6);
  assert.equal(await spectrum.locator('.color-spectrum__shade').count(), 66);
  assert.equal(await spectrum.locator('.color-spectrum__original').count(), 6);
  const beforeShade = await spectrum.locator('.color-spectrum__shade').nth(5).getAttribute('aria-label');
  await page.locator('#color-edit-panel .color-region__select').first().click();
  await page.getByRole('textbox', { name: 'HEX', exact: true }).fill('#123456');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  assert.equal((await originalHexes())[0], '#123456');
  assert.match(await spectrum.locator('.color-spectrum__original').first().getAttribute('aria-label'), /#123456/);
  assert.notEqual(await spectrum.locator('.color-spectrum__shade').nth(5).getAttribute('aria-label'), beforeShade);
  await toggle.click();
  assert.equal(await spectrum.count(), 0);
  await toggle.press('Enter');
  assert.equal(await spectrum.isVisible(), true);
  await spectrum.locator('.color-spectrum__original').first().click();
  assert.equal(await spectrum.locator('[data-original="true"]:focus').count(), 1, 'Original swatch focuses its matching spectrum step');
  await spectrum.locator('[data-original="true"]:focus').press('Tab');
  assert.equal(await spectrum.locator('.color-spectrum__shade:focus-visible').count(), 1);
  assert.deepEqual(errors, []);
  console.log(`Color spectrum passed: collapsed default, exact originals, inspection without mutation, six families, responsive targets, both themes and keyboard toggle. Artifacts: ${artifacts}`);
} catch (error) { await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true }); throw error; }
finally { await browser.close(); }
