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
const artifacts = '/private/tmp/nuance-size-space-review';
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
const sizingStudy = domain.createSizingStudy(crypto.randomUUID(), 'Sizing study', domain.createSizingConfiguration());
const spacingStudy = domain.createSpacingStudy(crypto.randomUUID(), 'Rhythm', domain.createSpacingConfiguration());
const looseSpacing = domain.createSpacingStudy(crypto.randomUUID(), 'Loose rhythm', { ...domain.createSpacingConfiguration(), 'padding-card': 'size-6' });
const interactionStudy = domain.createInteractionStudy(crypto.randomUUID(), 'Quiet states', { ...domain.createInteractionConfiguration(), focusWidth: 4, disabledOpacity: 25 });
let library = [sizingStudy, interactionStudy, spacingStudy, looseSpacing].map(document => ({ id: document.id, setting: document.setting, document, updated_at: new Date().toISOString() })), colorWrites = 0, typeWrites = 0, failSave = false;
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



async function saveSystem(name, copy = false) {
  await page.getByRole('button',{name:'Save Size & Space',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Save Size & Space',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill(name);
  if(copy) await dialog.getByLabel('Save as a new study',{exact:true}).check();
  await dialog.getByRole('button',{name:copy?'Save study':'Update study',exact:true}).click();
  await dialog.waitFor({state:'detached'});
}
try {
  await page.goto(base); await enterForm();
  assert.equal(await page.getByRole('button',{name:'Spacing',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Sizing',exact:true}).count(),0);
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Sizing study',exact:true}).click();
  assert.equal(await page.getByRole('region',{name:'Size & Space sample',exact:true}).count(),0);
  assert.equal(await page.locator('#form-edit-panel details').count(),0);
  assert.equal(await page.getByRole('table',{name:'Generated size tokens',exact:true}).isVisible(),true);
  const point=page.getByRole('slider',{name:'Curve point 1',exact:true});
  const initial=await point.getAttribute('aria-valuenow');
  await point.press('ArrowUp');
  assert.notEqual(await point.getAttribute('aria-valuenow'),initial);
  await page.getByRole('button',{name:'Reset Size & Space',exact:true}).click();
  assert.equal(await point.getAttribute('aria-valuenow'),initial);
  await saveSystem('Unified rhythm');
  let saved = library.find(row=>row.id===sizingStudy.id).document;
  assert.equal(saved.generatorVersion,'size-space-v1');
  assert.equal(saved.values.spacing['padding-card'],'size-4');
  assert.equal(JSON.stringify(library.filter(row=>row.setting==='spacing')),legacySpacingBefore);
  await page.getByLabel('Steps',{exact:true}).selectOption('8');
  await saveSystem('Second rhythm',true);
  const secondPadding=library.find(row=>row.document.name==='Second rhythm').document.resolvedTokens[4].value+'px';
  assert.equal(library.filter(row=>row.setting==='sizing').length,2);
  await page.getByRole('button',{name:'Save Size & Space',exact:true}).click();
  let dialog = page.getByRole('dialog',{name:'Save Size & Space',exact:true});
  await dialog.getByLabel('Save as a new study',{exact:true}).check();
  assert.equal(await dialog.getByRole('button',{name:'Replace study',exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByLabel('Max size',{exact:true}).fill('-1');
  assert.equal(await page.getByRole('button',{name:'Save Size & Space',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Reset Size & Space',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Save Size & Space',exact:true}).isEnabled(),true);
  for(const width of [1280,390,320]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:`${artifacts}/editor-${width}.png`,fullPage:true});
  }
  await page.setViewportSize({width:1280,height:1000});
  await page.getByRole('tab',{name:'Explore',exact:true}).click();
  await page.getByRole('button',{name:'Buttons',exact:true}).click();
  const systemChoice = page.getByLabel('Button Size & Space',{exact:true});
  assert.equal(await systemChoice.count(),1);
  assert.equal(await page.getByLabel('Button spacing scheme',{exact:true}).count(),0);
  await systemChoice.selectOption(sizingStudy.id);
  const buttonSample = page.getByRole('region',{name:'Button sample',exact:true});
  assert.equal(await buttonSample.getByRole('button').evaluate(node=>getComputedStyle(node).paddingLeft),sizingStudy.resolvedTokens[4].value+'px');
  await page.getByRole('button',{name:'Save buttons',exact:true}).click();
  dialog = page.getByRole('dialog',{name:'Save buttons',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Inherited buttons');
  await dialog.getByRole('button',{name:'Save study',exact:true}).click(); await dialog.waitFor({state:'detached'});
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Spacing configuration',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Sizing configuration',exact:true}).count(),0);
  await choose('Color palette'); await choose('Typeface');
  await page.getByRole('button',{name:'Size & Space configuration',exact:true}).click();
  await page.getByRole('button',{name:'Unified rhythm',exact:true}).click();
  await choose('Buttons configuration');
  const surface=page.locator('.designs-preview-panel .design-preview-surface');
  assert.equal(await surface.evaluate(node=>node.style.getPropertyValue('--preview-padding')),sizingStudy.resolvedTokens[4].value+'px');
  assert.equal(await surface.locator('.study-button--primary:visible').evaluate(node=>getComputedStyle(node).paddingLeft),sizingStudy.resolvedTokens[4].value+'px');
  await page.getByRole('button',{name:'Size & Space configuration',exact:true}).click();
  await page.getByRole('button',{name:'Second rhythm',exact:true}).click();
  assert.equal(await surface.evaluate(node=>node.style.getPropertyValue('--preview-padding')),secondPadding);
  assert.equal(await surface.locator('.study-button--primary:visible').evaluate(node=>getComputedStyle(node).paddingLeft),secondPadding);
  await page.getByRole('button',{name:'Size & Space configuration',exact:true}).click();
  await page.getByRole('button',{name:'Unified rhythm',exact:true}).click();
  // Dependent editors and Design consume the same scale; no spacing study is selected.
  await page.getByRole('button',{name:'Typeface',exact:true}).click();
  const typeDialog=page.getByRole('dialog',{name:'Choose Type',exact:true});
  await typeDialog.getByRole('button',{name:'Advanced',exact:true}).click();
  await typeDialog.getByRole('group',{name:'Body & UI',exact:true}).getByLabel('Font size',{exact:true}).selectOption('size-3');
  await typeDialog.getByRole('button',{name:'Apply',exact:true}).click();
  assert.equal(await surface.evaluate(node=>node.style.getPropertyValue('--preview-body-size')),sizingStudy.resolvedTokens[3].value+'px');
  await page.getByRole('button',{name:'Save design',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Save design',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Combined design');
  await dialog.getByRole('button',{name:'Save design',exact:true}).click(); await dialog.waitFor({state:'detached'});
  assert.equal(designs[0].document.forms.filter(form=>form.setting==='spacing').length,0);
  assert.equal(designs[0].document.forms.find(form=>form.setting==='sizing').values.spacing['padding-card'],'size-4');
  library=[];
  await page.reload();
  await page.getByRole('button',{name:'View Design',exact:true}).click();
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Combined design',exact:true}).click();
  assert.equal(await surface.locator('.study-button--primary:visible').evaluate(node=>getComputedStyle(node).paddingLeft),sizingStudy.resolvedTokens[4].value+'px');
  // Reopen a legacy snapshot without its library sources: its separate mappings still render exactly.
  designs=[{id:legacyDocument.id,document:legacyDocument,updated_at:new Date().toISOString()}];
  await page.reload(); await page.getByRole('button',{name:'View Design',exact:true}).click();
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Edit Legacy design',exact:true}).click();
  assert.equal(await surface.evaluate(node=>node.style.getPropertyValue('--preview-padding')),sizingStudy.resolvedTokens[6].value+'px');
  assert.equal(await page.getByRole('button',{name:'Spacing configuration',exact:true}).count(),0);
  assert.deepEqual(errors,[]); assert.equal(colorWrites,0); assert.equal(typeWrites,0);
  console.log('Size & Space: direct curve/table editor, single selector, reset, upgrade/update, two slots, inherited buttons, one-design snapshot, legacy snapshot preservation and mobile layouts passed.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
