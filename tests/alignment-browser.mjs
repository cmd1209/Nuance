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
await build({ stdin: { contents: `export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/buttons'; export * from './src/nuance/domain/spacing'; export * from './src/nuance/domain/radii'; export * from './src/nuance/domain/borders'; export * from './src/nuance/domain/designs'; export * from './src/nuance/domain/colorSpectrum'; export * from './src/nuance/export/designModel'; export * from './src/nuance/export/designFormats';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://localhost:5173';
const artifacts = '/private/tmp/nuance-alignment-review';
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
page.on('dialog', dialog => dialog.accept());






const click = name => page.getByRole('button',{name,exact:true}).click();
const closeTo=(a,b)=>assert.ok(Math.abs(a-b)<2,`${a} should be near ${b}`);
async function saveAlignment(name,copy=false) {
 await click('Save alignment');
 const dialog=page.getByRole('dialog',{name:'Save Alignment',exact:true});
 await dialog.getByLabel('Name',{exact:true}).fill(name);
 if(copy) await dialog.getByLabel('Save as a new study',{exact:true}).check();
 await dialog.getByRole('button',{name:copy || !library.some(row=>row.setting==='alignment') ? 'Save study':'Update study',exact:true}).click();
 await dialog.waitFor({state:'detached'});
}
try {
 await page.goto(base); await click('Explore Form'); await click('Alignment');
 const sample=page.getByRole('region',{name:'Alignment preview',exact:true});
 const group=page.getByRole('group',{name:'Content position',exact:true});
 assert.equal(await group.getByRole('button').count(),9);
 for(const vertical of ['Top','Middle','Bottom']) for(const horizontal of ['start','center','end']) {
  await group.getByRole('button',{name:vertical+' '+horizontal,exact:true}).click();
  assert.equal(await group.locator('[aria-pressed="true"]').count(),1);
  const metrics=await sample.evaluate(el=>{
   const content=el.querySelector('.alignment-editor__content'),outer=el.getBoundingClientRect(),inner=content.getBoundingClientRect(),style=getComputedStyle(el);
   return {outer:{x:outer.x,y:outer.y,width:outer.width,height:outer.height},inner:{x:inner.x,y:inner.y,width:inner.width,height:inner.height},padding:parseFloat(style.paddingTop),text:style.textAlign};
  });
  assert.equal(metrics.text,horizontal);
  const {outer,inner,padding}=metrics;
  if(horizontal==='start') closeTo(inner.x,outer.x+padding);
  else if(horizontal==='center') closeTo(inner.x+inner.width/2,outer.x+outer.width/2);
  else closeTo(inner.x+inner.width,outer.x+outer.width-padding);
  if(vertical==='Top') closeTo(inner.y,outer.y+padding);
  else if(vertical==='Middle') closeTo(inner.y+inner.height/2,outer.y+outer.height/2);
  else closeTo(inner.y+inner.height,outer.y+outer.height-padding);
 }
 await sample.evaluate(el=>el.dir='rtl');
 const rtl=await sample.evaluate(el=>({outer:el.getBoundingClientRect().x,inner:el.querySelector('.alignment-editor__content').getBoundingClientRect().x,padding:parseFloat(getComputedStyle(el).paddingInlineStart)}));
 closeTo(rtl.inner,rtl.outer+rtl.padding);
 await sample.evaluate(el=>el.dir='ltr');
 await click('Reset alignment');
 assert.equal(await group.getByRole('button',{name:'Middle start',exact:true}).getAttribute('aria-pressed'),'true');
 await group.getByRole('button',{name:'Bottom end',exact:true}).focus(); await page.keyboard.press('Enter');
 assert.equal(await group.getByRole('button',{name:'Bottom end',exact:true}).getAttribute('aria-pressed'),'true');
 await page.screenshot({path:artifacts+'/editor-desktop.png',fullPage:true});
 for(const width of [390,320]) {
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'alignment editor fits mobile');
 }
 await page.screenshot({path:artifacts+'/editor-mobile.png',fullPage:true});
 await saveAlignment('Bottom end');
 assert.deepEqual(library.find(row=>row.document.name==='Bottom end').document.values,{horizontal:'end',vertical:'end'});
 await page.getByRole('tablist',{name:'Form views',exact:true}).getByRole('tab',{name:'Saved',exact:true}).click();
 await click('Edit Bottom end');
 assert.equal(await group.getByRole('button',{name:'Bottom end',exact:true}).getAttribute('aria-pressed'),'true');
 await group.getByRole('button',{name:'Top center',exact:true}).click();
 await saveAlignment('Top center',true);
 await nav.getByRole('button',{name:'Design',exact:true}).click();
 await choose('Color palette'); await choose('Typeface'); await choose('Size & Space configuration');
 await click('Alignment configuration');
 const picker=page.getByRole('dialog',{name:'Choose or edit Alignment',exact:true});
 await picker.getByRole('button',{name:'Bottom end',exact:true}).click();
 const surface=page.locator('.designs-preview-panel .design-preview-surface');
 const copy=surface.locator('.landing-hero-copy:visible');
 assert.ok(['flex-end','end','flow-end'].includes(await copy.evaluate(el=>getComputedStyle(el).alignItems)));
 assert.equal(await copy.evaluate(el=>getComputedStyle(el).textAlign),'end');
 assert.ok(['flex-end','end','flow-end'].includes(await surface.locator('.landing-hero:visible').evaluate(el=>getComputedStyle(el).alignItems)));
 await page.setViewportSize({width:1440,height:1000});
 await page.screenshot({path:artifacts+'/design-desktop.png',fullPage:true});
 for(const width of [390,320]) {
  await page.setViewportSize({width,height:844});
  assert.equal(await copy.evaluate(el=>getComputedStyle(el).textAlign),'end');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'landing alignment fits mobile');
 }
 await page.getByRole('tab',{name:'Dashboard',exact:true}).click();
 const metrics=surface.locator('.preview-dashboard:visible .preview-metrics > div');
 assert.ok(['flex-end','end','flow-end'].includes(await metrics.first().evaluate(el=>getComputedStyle(el).alignItems)));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'dashboard alignment fits mobile');
 await click('Save design');
 const save=page.getByRole('dialog',{name:'Save design',exact:true});
 await save.getByLabel('Name',{exact:true}).fill('Aligned design');
 await save.getByRole('button',{name:'Save design',exact:true}).click(); await save.waitFor({state:'detached'});
 assert.deepEqual(designs[0].document.forms.find(form=>form.setting==='alignment').values,{horizontal:'end',vertical:'end'});
 const model=domain.createDesignExportModel(designs[0].document),exported=await context.newPage();
 await exported.setContent('<style>'+domain.exportTokensCss(model)+'</style><section class="nuance-alignment" style="width:400px;height:300px"><article style="width:150px;height:80px">Aligned content</article></section>');
 const box=await exported.locator('section').boundingBox(),content=await exported.locator('article').boundingBox();
 closeTo(content.x+content.width,box.x+box.width); closeTo(content.y+content.height,box.y+box.height);
 await exported.close();
 assert.equal(colorWrites,0); assert.equal(typeWrites,0); assert.deepEqual(errors,[]);
 console.log('PASS Alignment: all nine positions, writing direction, reset, keyboard controls, save/reopen, both Design templates, mobile layout and CSS export');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
