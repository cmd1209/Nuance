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
const artifacts = '/private/tmp/nuance-save-dialog-review';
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
    designs = [row, ...designs.filter(item => item.id !== row.id)]; return reply(row);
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






const click = name => page.getByRole('button',{name,exact:true}).click();
const initialRows=Array.from({length:4},(_,index)=>{
  const document=domain.readDesign({...legacyDocument,id:crypto.randomUUID(),name:`Saved design ${index+1}`});
  return {id:document.id,document,updated_at:`2026-12-${String(index+1).padStart(2,'0')}T10:00:00Z`};
});
designs=structuredClone(initialRows);
async function compactCheckbox(dialog,name) {
  const checkbox=dialog.getByRole('checkbox',{name,exact:true});
  const geometry=await checkbox.evaluate(input=>{
    const rect=input.getBoundingClientRect(),label=input.closest('label');
    const range=document.createRange();range.selectNodeContents(label);range.setStartAfter(input);
    const text=range.getBoundingClientRect();
    return {width:rect.width,height:rect.height,padding:getComputedStyle(input).padding,labelHeight:label.getBoundingClientRect().height,delta:text.left-rect.right};
  });
  assert.equal(geometry.width,20);assert.equal(geometry.height,20);assert.equal(geometry.padding,'0px');
  assert.ok(geometry.delta>=0&&geometry.delta<=12,'label sits beside its checkbox');
  assert.ok(geometry.labelHeight<=44,'checkbox row stays compact');
  assert.equal(await dialog.evaluate(node=>node.scrollWidth>node.clientWidth),false,'dialog content fits');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  return checkbox;
}
try {
  await page.goto(base); await click('View Design');
  await page.getByRole('heading',{name:'Saved design 4',exact:true}).waitFor();
  const dialog=page.getByRole('dialog',{name:'Save design',exact:true});
  for(const width of [1440,390,320]) {
    await page.setViewportSize({width,height:900});
    for(const theme of ['dark','light']) {
      if(await page.locator('.nuance-app').getAttribute('data-theme')!==theme) await click(`Switch to ${theme} theme`);
      if(width<=1024) await click('More design actions');
      await click('Save design');
      const checkbox=await compactCheckbox(dialog,'Save as a new design');
      assert.equal(await checkbox.isDisabled(),true,'copying is unavailable when all slots are full');
      assert.equal(await dialog.getByRole('button',{name:'Update design',exact:true}).isEnabled(),true);
      const actions=await dialog.locator('.account-dialog__actions').boundingBox();
      const notice=await dialog.getByText('All four slots are in use. You can update a saved design or delete one to make room.',{exact:true}).boundingBox();
      assert.ok(actions.y-notice.y-notice.height>=7,'quota message has space before actions');
      await page.screenshot({path:`${artifacts}/save-${width}-${theme}.png`});
      await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
    }
  }
  await page.setViewportSize({width:1440,height:1000});
  await click('Save design');
  await dialog.getByLabel('Name',{exact:true}).fill('Updated design');
  await dialog.getByRole('button',{name:'Update design',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(designs.length,4,'update uses the existing slot');
  assert.equal(designs.find(row=>row.id===initialRows[3].id).document.name,'Updated design');
  designs=structuredClone(initialRows.slice(0,3));
  await page.reload();await click('View Design');
  await page.getByRole('heading',{name:'Saved design 3',exact:true}).waitFor();
  await click('Save design');
  const copy=await compactCheckbox(dialog,'Save as a new design');
  assert.equal(await copy.isEnabled(),true);
  await copy.check();
  await dialog.getByLabel('Name',{exact:true}).fill('A new copy');
  await dialog.getByRole('button',{name:'Save design',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(designs.length,4);
  assert.ok(designs.some(row=>row.document.name==='A new copy'&&!initialRows.some(original=>original.id===row.id)));
  await click('Typeface');
  const typeDialog=page.locator('.design-type-dialog');
  await compactCheckbox(typeDialog,'Pair typefaces');
  await typeDialog.getByRole('checkbox',{name:'Pair typefaces',exact:true}).check();
  await page.keyboard.press('Escape');
  await nav.getByRole('button',{name:'Form',exact:true}).click();
  await click('Size & Space');await click('Save Size & Space');
  const formDialog=page.getByRole('dialog',{name:'Save Size & Space',exact:true});
  const formCopy=await compactCheckbox(formDialog,'Save as a new study');
  await formCopy.check();
  assert.equal(await formDialog.getByLabel('Study to replace',{exact:true}).isVisible(),true);
  await page.setViewportSize({width:320,height:844});
  await compactCheckbox(formDialog,'Save as a new study');
  await formDialog.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(colorWrites,0);assert.equal(typeWrites,0);assert.deepEqual(errors,[]);
  console.log('PASS: compact native checkboxes and readable labels in Design, Form and type dialogs; full-slot updates, new copies, both themes and desktop/mobile layout.');
} finally {await browser.close();await rm(temporary,{recursive:true,force:true});}
