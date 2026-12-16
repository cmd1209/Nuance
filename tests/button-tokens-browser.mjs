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
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-button-tokens-review';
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
const font = domain.TYPEFACES[0];
let designs = [];
const sizingStudy = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Size & Space', domain.createSizingConfiguration(), domain.createSpacingConfiguration());
const larger = domain.createSizeSpaceStudy(crypto.randomUUID(), 'Larger scale', { ...domain.createSizingConfiguration(), maxSize: 256 }, domain.createSpacingConfiguration());
const spacingStudy = domain.createSpacingStudy(crypto.randomUUID(), 'Rhythm', domain.createSpacingConfiguration());
const looseSpacing = domain.createSpacingStudy(crypto.randomUUID(), 'Loose rhythm', { ...domain.createSpacingConfiguration(), 'padding-card': 'size-6' });
const interactionStudy = domain.createInteractionStudy(crypto.randomUUID(), 'Quiet states', { ...domain.createInteractionConfiguration(), focusWidth: 4, disabledOpacity: 25 });
let library = [sizingStudy, larger, interactionStudy, spacingStudy, looseSpacing].map(document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() })), colorWrites = 0, typeWrites = 0, failSave = false;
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




async function saveButtons() {
  await page.getByRole('button',{name:'Save buttons',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Save buttons',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Token buttons');
  await dialog.getByRole('button',{name:'Save study',exact:true}).click();
  await dialog.waitFor({state:'detached'});
}
try {
  await page.goto(base); await enterForm();
  await page.getByRole('button',{name:'Buttons',exact:true}).click();
  for (const name of ['Create a button', 'Continue', 'Yes, add a second size', 'Continue', 'Yes, add a third size', 'Continue']) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  for (const name of ['Leading icon', 'Trailing icon', 'Icon only']) await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('button', { name: 'Continue to styles', exact: true }).click();
  for (const name of ['Secondary', 'Outline', 'Ghost', 'Link']) await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('button', { name: 'Review button family', exact: true }).click();
  const sample=page.getByRole('region',{name:'Button sample',exact:true});
  const dimension=property=>sample.getByRole('button').evaluate((node,property)=>getComputedStyle(node)[property],property);
  const height=page.getByRole('combobox',{name:'Minimum height',exact:true});
  assert.match(await height.inputValue(),/^size-/);
  assert.equal(await height.locator('optgroup[label="Fixed"]').count(),0);
  assert.equal(await height.locator('option[value="36px"]').count(),0);
  assert.equal(await height.locator('option[value="override"]').textContent(),'Override…');
  const originalHeight=await dimension('minHeight');
  const originalGap=await dimension('columnGap');
  await height.selectOption('override');
  const heightInput=page.getByRole('spinbutton',{name:'Minimum height',exact:true});
  assert.equal(await heightInput.evaluate(node=>node===document.activeElement),true);
  assert.equal(await dimension('minHeight'),originalHeight,'entering override preserves the current value');
  for(const invalid of ['', '-1','4097','37.5']) {
    await heightInput.fill(invalid);
    await page.waitForFunction(()=>document.querySelector('button[aria-label="Save buttons"]').disabled);
    assert.equal(await page.getByRole('button',{name:'Save buttons',exact:true}).isDisabled(),true);
  }
  await heightInput.fill('37');
  assert.equal(await dimension('minHeight'),'37px');
  await page.waitForFunction(()=>!document.querySelector('button[aria-label="Save buttons"]').disabled);
  assert.equal(await page.getByRole('button',{name:'Save buttons',exact:true}).isEnabled(),true);
  await page.getByRole('combobox',{name:'Horizontal padding',exact:true}).selectOption('override');
  const paddingInput=page.getByRole('spinbutton',{name:'Horizontal padding',exact:true});
  await paddingInput.fill('23');
  assert.equal(await dimension('paddingLeft'),'23px');
  assert.equal(await dimension('columnGap'),originalGap,'overriding padding preserves the gap token');
  assert.match(await page.getByRole('combobox',{name:'Icon gap',exact:true}).inputValue(),/gap-size/);
  await page.getByLabel('Button size',{exact:true}).selectOption('small');
  assert.equal(await page.getByRole('spinbutton',{name:'Horizontal padding',exact:true}).count(),0);
  await page.getByLabel('Button size',{exact:true}).selectOption('medium');
  assert.equal(await paddingInput.inputValue(),'23');
  await page.getByLabel('Button Size & Space',{exact:true}).selectOption(larger.id);
  assert.equal(await dimension('paddingLeft'),'23px');
  assert.notEqual(await dimension('columnGap'),originalGap,'other references continue to follow the selected scale');
  await page.getByRole('button',{name:'Use token for minimum height',exact:true}).click();
  assert.equal(await height.evaluate(node=>node===document.activeElement),true);
  assert.match(await height.inputValue(),/^size-/);
  await page.getByLabel('Button Size & Space',{exact:true}).selectOption(sizingStudy.id);
  for(const width of [1280,390,320]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:`${artifacts}/editor-${width}.png`,fullPage:true});
  }
  await page.setViewportSize({width:1280,height:1000});
  await saveButtons();
  const saved=library.find(row=>row.document.name==='Token buttons').document;
  assert.equal(saved.generatorVersion,'buttons-v2');
  assert.equal(saved.values.sizes.medium.paddingX,'23px');
  assert.equal(saved.values.sizes.medium.gap,'gap-size-01');
  assert.match(saved.values.sizes.medium.fontSize,/^size-/);
  const legacy={...domain.createButtonsStudy(crypto.randomUUID(),'Legacy buttons',domain.createButtonsConfiguration()),generatorVersion:'buttons-v1'};
  library.unshift({id:legacy.id,setting:legacy.setting,document:legacy,updated_at:new Date().toISOString()});
  await page.reload(); await enterForm();
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Legacy buttons',exact:true}).click();
  assert.equal(await page.getByRole('spinbutton',{name:'Minimum height',exact:true}).inputValue(),'44');
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Token buttons',exact:true}).click();
  assert.equal(await paddingInput.inputValue(),'23');
  assert.equal(await page.getByRole('combobox',{name:'Icon gap',exact:true}).inputValue(),'gap-size-01');
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  await choose('Color palette'); await choose('Typeface'); await choose('Size & Space configuration');
  await page.getByRole('button',{name:'Buttons configuration',exact:true}).click();
  await page.getByRole('button',{name:'Token buttons',exact:true}).click();
  const surface=page.locator('.designs-preview-panel .design-preview-surface');
  const preview=surface.locator('.study-button--primary:visible');
  assert.equal(await preview.evaluate(node=>getComputedStyle(node).paddingLeft),'23px');
  await page.getByRole('button',{name:'Save design',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Save design',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Token design');
  await dialog.getByRole('button',{name:'Save design',exact:true}).click(); await dialog.waitFor({state:'detached'});
  library=[];
  await page.reload(); await page.getByRole('button',{name:'View Design',exact:true}).click();
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Token design',exact:true}).click();
  assert.equal(await preview.evaluate(node=>getComputedStyle(node).paddingLeft),'23px');
  assert.deepEqual(errors,[]); assert.equal(colorWrites,0); assert.equal(typeWrites,0);
  console.log('Token-first buttons: token menus, independent pixel overrides, validation, focus, per-size persistence, changing scales, v1 compatibility, saved design snapshots and mobile layouts passed.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
