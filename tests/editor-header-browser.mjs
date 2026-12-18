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
const artifacts = '/private/tmp/nuance-editor-header-review';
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
let colorLibrary=[{id:composition.id,document:composition,updated_at:new Date().toISOString()}];
let typeLibrary=[{font_id:font.id,source:font.source,registry_version:domain.TYPEFACE_REGISTRY_VERSION,updated_at:new Date().toISOString()}];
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
  if (url.pathname.endsWith('/compositions')) { if(request.method()==='GET') return reply(colorLibrary); colorWrites++; const body=request.postDataJSON(); const row={...body,updated_at:new Date().toISOString()}; colorLibrary=[row,...colorLibrary.filter(item=>item.id!==row.id)]; return reply(row); }
  if (url.pathname.endsWith('/typeface_favorites')) { if(request.method()==='GET') return reply(typeLibrary); typeWrites++; const body=request.postDataJSON(); const row={...body,updated_at:new Date().toISOString()}; typeLibrary=[row,...typeLibrary.filter(item=>item.font_id!==row.font_id)]; return reply(row); }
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
const colorPanel=page.locator('#color-edit-panel'),typePanel=page.locator('#types-edit-panel'),formPanel=page.locator('#form-edit-panel');
async function exploreForm(name) {
  await page.getByRole('tab',{name:'Explore',exact:true}).click();await click(name);
}
async function checkHeader(panel,label) {
  const header=panel.locator('.editor-header');
  assert.equal(await header.count(),1,`${label}: a single editor header`);
  assert.equal(await panel.locator('.composition-actions').count(),0,`${label}: no bottom toolbar`);
  const geometry=await header.evaluate(node=>({
    left:node.getBoundingClientRect().left,right:node.getBoundingClientRect().right,
    actions:[...node.querySelectorAll('button')].map(button=>({left:button.getBoundingClientRect().left,right:button.getBoundingClientRect().right})),
    overflow:document.documentElement.scrollWidth>innerWidth,width:innerWidth,
  }));
  assert.equal(geometry.overflow,false,`${label}: page fits`);
  assert.ok(geometry.left>=0&&geometry.right<=geometry.width,`${label}: header fits`);
  assert.ok(geometry.actions.every(button=>button.left>=0&&button.right<=geometry.width),`${label}: actions fit`);
  return header;
}
async function sticks(panel,label) {
  const header=panel.locator('.editor-header--sticky');
  await header.evaluate(node=>window.scrollTo({top:node.getBoundingClientRect().top+scrollY+100,behavior:'instant'}));
  const geometry=await header.evaluate(node=>({
    top:node.getBoundingClientRect().top,
    heading:node.closest('.section-layout').querySelector('.section-layout__heading').getBoundingClientRect().bottom,
  }));
  assert.ok(Math.abs(geometry.top-geometry.heading)<=2,`${label}: header sticks under the section heading ${JSON.stringify(geometry)}`);
}
try {
  await page.goto(base);await click('Explore Color');await page.locator('.palette-card:visible').first().click();
  let header=await checkHeader(colorPanel,'Color');
  assert.equal(await header.getByRole('button',{name:'Advanced',exact:true}).count(),1);
  assert.equal(await header.getByRole('button',{name:'Save composition',exact:true}).count(),1);
  const initial=await colorPanel.locator('.color-region').evaluateAll(nodes=>nodes.map(node=>node.dataset.hex));
  await colorPanel.locator('.color-region__select').first().click();
  await page.getByRole('textbox',{name:'HEX',exact:true}).fill('#123456');await click('Close color editor');
  await click('Reset composition');
  assert.deepEqual(await colorPanel.locator('.color-region').evaluateAll(nodes=>nodes.map(node=>node.dataset.hex)),initial);
  await click('Save composition');await page.getByText('Composition saved to your account.',{exact:true}).waitFor();
  assert.equal(colorWrites,1);
  while(await colorPanel.locator('.color-region').count()<6)await click('Add color');
  await click('Advanced');
  await sticks(colorPanel,'Color');
  await page.screenshot({path:`${artifacts}/color-sticky-desktop.png`});
  await nav.getByRole('button',{name:'Type',exact:true}).click();await click('Preview Inter');
  header=await checkHeader(typePanel,'Type');
  assert.equal(await header.getByRole('button',{name:'Reset typeface',exact:true}).count(),1);
  assert.equal(await header.getByRole('button',{name:'Save typeface',exact:true}).count(),1);
  await click('Show alphabet');await click('Edit text');
  const text='A considered type specimen with plenty of room to edit. '.repeat(24);
  await page.getByRole('textbox',{name:'Specimen text',exact:true}).fill(text);
  await page.getByRole('textbox',{name:'Specimen text',exact:true}).press('Control+Enter');
  await sticks(typePanel,'Type');
  await click('Save typeface');await page.getByText('Typeface saved to your account.',{exact:true}).waitFor();
  assert.equal(typeLibrary.find(item=>item.font_id===font.id).custom_text,text);
  await click('Reset typeface');assert.equal(await page.getByRole('button',{name:'Show alphabet',exact:true}).count(),1);
  await nav.getByRole('button',{name:'Form',exact:true}).click();await click('Size & Space');
  header=await checkHeader(formPanel,'Size & Space');
  const maximum=page.getByRole('spinbutton',{name:'Max size',exact:true});
  const savedMaximum=await maximum.inputValue();await maximum.fill('192');await click('Reset Size & Space');assert.equal(await maximum.inputValue(),savedMaximum);
  await maximum.fill('384');await click('Save Size & Space');
  const dialog=page.getByRole('dialog',{name:'Save Size & Space',exact:true});
  await dialog.getByLabel('Name',{exact:true}).fill('Header scale');await dialog.getByRole('button',{name:'Update study',exact:true}).click();await dialog.waitFor({state:'detached'});
  assert.equal(library.find(item=>item.id===larger.id).document.values.maxSize,384);
  await exploreForm('Buttons');
  await page.locator('.buttons-editor__advanced > summary').click();await page.locator('.buttons-editor__states > summary').click();
  await sticks(formPanel,'Buttons');
  await click('Reset buttons');await page.getByRole('heading',{name:'Your button family.',exact:true}).waitFor();
  for(const width of [1440,390,320]) {
    await page.setViewportSize({width,height:800});
    for(const name of ['Size & Space','Alignment','Density','Gradients','Grids','Containers','Surface treatment','Radii','Borders','Buttons']) {
      await exploreForm(name);await checkHeader(formPanel,`${name} ${width}`);
    }
    await formPanel.locator('.editor-header').scrollIntoViewIfNeeded();
    await page.screenshot({path:`${artifacts}/form-${width}.png`});
    await nav.getByRole('button',{name:'Type',exact:true}).click();await checkHeader(typePanel,`Type ${width}`);
    await typePanel.locator('.editor-header').scrollIntoViewIfNeeded();await page.screenshot({path:`${artifacts}/type-${width}.png`});
    await nav.getByRole('button',{name:'Color',exact:true}).click();await checkHeader(colorPanel,`Color ${width}`);
    await sticks(colorPanel,`Color ${width}`);await page.screenshot({path:`${artifacts}/color-${width}.png`});
    await nav.getByRole('button',{name:'Design',exact:true}).click();
    const designHeader=page.locator('.designs-template-controls');
    assert.equal(await designHeader.locator('.editor-header__actions').count(),1,'Design uses the shared header');
    assert.equal(await designHeader.getByRole('button',{name:'Save design',exact:true}).count(),1);
    assert.equal(await page.locator('#designs-edit-panel .composition-actions').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await designHeader.scrollIntoViewIfNeeded();await page.screenshot({path:`${artifacts}/design-${width}.png`});
    await nav.getByRole('button',{name:'Form',exact:true}).click();
  }
  await click('Switch to light theme');await formPanel.locator('.editor-header').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${artifacts}/form-320-light.png`});
  assert.equal(colorWrites,1);assert.equal(typeWrites,1);assert.deepEqual(errors,[]);
  console.log('PASS: shared editor headers in Color/Type/Form/Design, actions before content, protected source state, reset/save/mode behavior, sticky scrolling and desktop/mobile layout.');
} finally {await browser.close();await rm(temporary,{recursive:true,force:true});}
