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
const artifacts = '/private/tmp/nuance-form-switcher-review';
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
      const row = { ...body, id: body.id ?? url.searchParams.get('id')?.slice(3), updated_at: new Date().toISOString() }; library.unshift(row); return reply(row);
    }
    assert.equal(request.method(), 'PATCH');
    const row = library.find(row => row.id === id);
    assert.ok(row, 'updates target an existing record');
    row.document = body.document; row.updated_at = new Date().toISOString(); return reply(row);
  }
  if (url.pathname.endsWith('/designs')) {
    if (request.method() === 'GET') return reply(designs);
    const body = request.postDataJSON();
    const row = { ...body, id: body.id ?? url.searchParams.get('id')?.slice(3), updated_at: new Date().toISOString() };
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
let acceptChanges = true; page.on('dialog', dialog => acceptChanges ? dialog.accept() : dialog.dismiss());






const click = name => page.getByRole('button', { name, exact: true }).click();
const maximum = page.getByRole('spinbutton', { name: 'Max size', exact: true });
const switcher = page.locator('.form-study-switcher');
async function explore(component) {
  await page.getByRole('tab', { name: 'Explore', exact: true }).click();
  await click(component);
}
async function save(name, replace) {
  await click('Save Size & Space');
  const dialog = page.getByRole('dialog', { name: 'Save Size & Space', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (replace) await dialog.getByLabel('Study to replace').selectOption(replace);
  await dialog.getByRole('button', { name: replace ? 'Replace study' : 'Save study', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}
try {
  await page.goto(base); await enterForm();
  assert.equal(await page.locator('#form-saved-tab').count(), 0);
  await click('Size & Space');
  assert.equal(await maximum.inputValue(), '256', 'first entry opens an existing saved scheme');
  assert.deepEqual(await switcher.locator('[data-form-study-id]').allTextContents(), ['Larger scale', 'Size & Space']);
  await click('Edit Size & Space'); assert.equal(await maximum.inputValue(), '128');
  await maximum.fill('192'); acceptChanges = false;
  await click('Edit Larger scale'); assert.equal(await maximum.inputValue(), '192', 'cancel preserves unsaved input');
  assert.equal(await switcher.getByRole('button', {name:'Edit Size & Space', exact:true}).getAttribute('aria-pressed'), 'true');
  acceptChanges = true; await click('Edit Larger scale'); assert.equal(await maximum.inputValue(), '256');
  await click('New Size & Space'); assert.equal(await maximum.inputValue(), '128');
  await explore('Size & Space');
  assert.equal(await switcher.getByRole('button',{name:'New Size & Space',exact:true}).getAttribute('aria-pressed'), 'true', 'intentional New draft survives Explore');
  await maximum.fill('224'); await save('Custom', sizingStudy.id);
  assert.equal(await switcher.getByRole('button',{name:'Edit Custom',exact:true}).getAttribute('aria-pressed'), 'true');
  assert.equal(library.filter(row=>row.setting==='sizing').length, 2);
  await click('Delete Custom');
  await switcher.getByRole('button',{name:'Edit Custom',exact:true}).waitFor({state:'detached'});
  assert.equal(await maximum.inputValue(),'224','delete preserves current values as a draft');
  assert.equal(await page.locator('#form-study-new').evaluate(node=>node===document.activeElement),true);
  const longName='A saved spacing scheme with a longer descriptive name for a real project';
  await save(longName);
  acceptChanges = false;
  await click('Edit Larger scale');
  assert.equal(await maximum.inputValue(),'256','saved values switch without a false unsaved-change prompt');
  await click(`Edit ${longName}`);
  assert.equal(await maximum.inputValue(),'224');
  acceptChanges = true;
  for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:900});
    const geometry=await switcher.evaluate(node=>({overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...node.querySelectorAll('button')].map(button=>({width:button.getBoundingClientRect().width,height:button.getBoundingClientRect().height,overflow:button.scrollWidth>button.clientWidth}))}));
    assert.equal(geometry.overflow,false,`page fits at ${width}`);
    const controlHeight=await page.evaluate(()=>(()=>{const probe=document.createElement('div');probe.style.height='var(--control-height)';document.body.append(probe);const height=probe.getBoundingClientRect().height;probe.remove();return height;})());
    assert.ok(geometry.buttons.every(button=>button.width>=controlHeight&&button.height>=controlHeight&&!button.overflow),JSON.stringify(geometry));
    await switcher.scrollIntoViewIfNeeded();
    await page.screenshot({path:`${artifacts}/switcher-${width}.png`});
  }
  await explore('Alignment');
  assert.equal(await switcher.locator('[data-form-study-id]').count(),0,'saved names are scoped to component');
  assert.equal(await switcher.getByRole('button',{name:'New Alignment',exact:true}).isVisible(),true);
  await explore('Size & Space');
  assert.equal(await maximum.inputValue(),'224','component remembers its active saved scheme');
  await page.setViewportSize({width:1440,height:1000});
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  await click('Size & Space configuration');
  const picker=page.getByRole('dialog',{name:'Choose or edit Size & Space',exact:true});
  await picker.getByRole('button',{name:`Edit ${longName}`,exact:true}).click();
  assert.equal(await maximum.inputValue(),'224');
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  await click('Density configuration');
  await click('Open Density editor');
  await page.locator('#form-edit-panel').getByRole('heading',{name:'Density',exact:true}).waitFor();
  assert.equal(await switcher.getByRole('button',{name:'New Density',exact:true}).isVisible(),true);
  assert.equal(await page.locator('#form-saved-panel').count(),0);
  assert.equal(colorWrites,0); assert.equal(typeWrites,0); assert.deepEqual(errors,[]);
  console.log('PASS: inline saved names, protected switching, persistent New draft, replace/save/delete, scoped editors, Design routing, and desktop/mobile wrapping.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
