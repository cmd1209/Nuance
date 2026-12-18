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
const artifacts = '/private/tmp/nuance-consolidated-design-review';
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
let acceptDiscard=true; page.on('dialog',dialog=>acceptDiscard?dialog.accept():dialog.dismiss());






const click = name => page.getByRole('button',{name,exact:true}).click();
const densityStudy=domain.createDensityStudy(crypto.randomUUID(),'Compact layouts',{preset:'compact'});
library.push({id:densityStudy.id,setting:'density',document:densityStudy,updated_at:new Date().toISOString()});
const document=domain.readDesign({...legacyDocument,name:'Quiet studio',forms:[sizingStudy,buttonsStudy,densityStudy],density:'compact'});
designs=[{id:document.id,document,updated_at:new Date().toISOString()}];
const title=page.locator('.designs-template-controls__title');
const panel=page.locator('.designs-preview-panel');
const surface=panel.locator('.design-preview-surface');
const previewTools=page.getByRole('group',{name:'Preview controls',exact:true});
async function settings() {
  const button=previewTools.getByRole('button',{name:'Preview settings',exact:true});
  if(await button.getAttribute('aria-expanded')!=='true')await button.click();
  return previewTools.getByRole('group',{name:'Preview settings',exact:true});
}
async function more(action) {
  await click('More design actions');
  await page.getByRole('group',{name:'More design actions',exact:true}).getByRole('button',{name:action,exact:true}).click();
}
async function statusBelowPreview() {
  assert.equal(await page.locator('.designs-ingredients .design-preview__status').count(),0);
  assert.equal(await panel.locator('.design-preview__status').evaluateAll(nodes=>{
    const surface=document.querySelector('.designs-preview-panel .design-preview-surface').getBoundingClientRect();
    return nodes.every(node=>node.getBoundingClientRect().top>=surface.bottom-1);
  }),true,'all preview status appears after the surface');
}
try {
  await page.goto(base);await click('View Design');
  await page.getByRole('heading',{name:'Quiet studio',exact:true}).waitFor();
  const identity=page.locator('.designs-template-controls');
  assert.equal(await identity.getByRole('button',{name:'Save design',exact:true}).count(),1);
  assert.equal(await identity.getByRole('button',{name:'Reload design',exact:true}).count(),1);
  assert.equal(await identity.getByRole('button',{name:'More design actions',exact:true}).count(),1);
  const nameGap=await identity.evaluate(node=>node.querySelector('[aria-label="Reload design"]').getBoundingClientRect().left-node.querySelector('h2').getBoundingClientRect().right);
  assert.ok(nameGap>=0&&nameGap<=24,'primary actions stay immediately beside a short design name');
  await page.screenshot({path:`${artifacts}/editor-short-name-desktop.png`});
  assert.equal(await page.getByLabel('Layout density',{exact:true}).count(),0);
  assert.equal(await page.locator('.designs-settings').count(),0);
  assert.equal(await surface.getAttribute('data-density'),'compact');
  assert.equal(await panel.getByRole('group',{name:'Preview controls',exact:true}).count(),1);
  assert.equal(await page.getByRole('button',{name:'Export design',exact:true}).count(),0,'secondary actions stay in the menu');
  let options=await settings();
  await options.getByLabel('Interaction preview state',{exact:true}).selectOption('hover');
  await options.getByLabel('Button preview size',{exact:true}).selectOption('large');
  assert.equal(await surface.getAttribute('data-state'),'hover');
  await page.keyboard.press('Escape');
  assert.equal(await previewTools.getByRole('button',{name:'Preview settings',exact:true}).evaluate(node=>node===document.activeElement),true);
  await page.getByRole('tab',{name:'Dashboard',exact:true}).click();
  acceptDiscard=false;await click('Reload design');
  assert.equal(await surface.getAttribute('data-template'),'dashboard','cancel protects the changed design');
  acceptDiscard=true;await click('Reload design');
  assert.equal(await surface.getAttribute('data-template'),'landing');
  assert.equal(await surface.getAttribute('data-state'),'default');
  assert.equal(await surface.getAttribute('data-density'),'compact','reload retains component-owned density');
  assert.equal(designs.length,1);
  await page.getByRole('tab',{name:'Dashboard',exact:true}).click();
  await click('Save design');
  let dialog=page.getByRole('dialog',{name:'Save design',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Consolidated studio');
  await dialog.getByRole('button',{name:'Update design',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await title.textContent(),'Consolidated studio');
  assert.equal(designs[0].document.template,'dashboard');
  await more('Rename design');
  dialog=page.getByRole('dialog',{name:'Rename design',exact:true});
  const longName='A thoughtfully consolidated studio with a deliberately long design name';
  await dialog.getByLabel('Name',{exact:true}).fill(longName);
  await dialog.getByRole('button',{name:'Rename design',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  await more('Export design');
  await page.getByRole('dialog',{name:'Export design',exact:true}).getByRole('button',{name:'Cancel',exact:true}).click();
  await surface.getByRole('button',{name:'Inspect primary button',exact:true}).click();
  const inspector=page.getByRole('region',{name:'Button inspector',exact:true});
  await inspector.waitFor();
  assert.equal(await identity.getByRole('button',{name:'Save design',exact:true}).isVisible(),true,'document actions stay accessible during inspection');
  await click('Back to ingredients');
  for(const width of [1440,1100,1025,900,390,320]) {
    await page.setViewportSize({width,height:900});
    await title.waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`no page overflow at ${width}px`);
    const placement=await title.evaluate(node=>({
      mobile:!!node.closest('.design-editing-bar'),
      barHeight:node.closest('.design-editing-bar')?.getBoundingClientRect().height,
      inside:node.getBoundingClientRect().right<=innerWidth,
    }));
    assert.equal(placement.mobile,width<=1024);
    assert.equal(placement.inside,true);
    if(width<=1024)assert.ok(placement.barHeight<130,'mobile editing tools stay compact');
    const order=await previewTools.evaluate(node=>{
      const surface=document.querySelector('.designs-preview-panel .design-preview-surface');
      return {above:!!(node.compareDocumentPosition(surface)&Node.DOCUMENT_POSITION_FOLLOWING),below:!!(surface.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING)};
    });
    assert.equal(width<=1024?order.below:order.above,true,'mobile keeps its single template control below the preview');
    assert.equal(await page.getByRole('tablist',{name:'Preview template',exact:true}).count(),1);
    options=await settings();
    assert.equal(await options.getByLabel('Layout density',{exact:true}).count(),0);
    const box=await options.boundingBox();
    assert.ok(box.x>=0&&box.x+box.width<=width,'preview settings fit the viewport');
    await options.getByLabel('Interaction preview state',{exact:true}).selectOption('focus');
    await page.keyboard.press('Escape');
    await statusBelowPreview();
    await click('More design actions');
    const menuBox=await page.getByRole('group',{name:'More design actions',exact:true}).boundingBox();
    assert.ok(menuBox.x>=0&&menuBox.x+menuBox.width<=width,'document menu fits beside its trigger');
    await page.keyboard.press('Escape');
    if(width<=1024)await page.getByRole('region',{name:'Design editing tools',exact:true}).scrollIntoViewIfNeeded();
    else await page.locator('.section-layout__heading:visible').scrollIntoViewIfNeeded();
    await page.screenshot({path:`${artifacts}/editor-${width}-dark.png`});
  }
  await click('Switch to light theme');
  await page.screenshot({path:`${artifacts}/editor-320-light.png`});
  await more('New design');
  assert.equal(await title.textContent(),'Untitled design');
  assert.equal(await page.getByRole('button',{name:'Reload design',exact:true}).isDisabled(),true);
  assert.equal(colorWrites,0);assert.equal(typeWrites,0);assert.deepEqual(errors,[]);
  console.log('PASS: consolidated name/save/reload actions, secondary menu and preview controls, component density, status placement, protected reload, save/rename/export, inspection and desktop/mobile layouts.');
} finally {await browser.close();await rm(temporary,{recursive:true,force:true});}
