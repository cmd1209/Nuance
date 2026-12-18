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
const artifacts = '/private/tmp/nuance-design-default-review';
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
let holdDesigns = false, releaseDesigns;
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
    if (request.method() === 'GET') { if (holdDesigns) await new Promise(resolve => { releaseDesigns = resolve; }); return reply(designs); }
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






const click = async name => {
  const button=page.getByRole('button',{name,exact:true});
  if(['New design','Rename design','Delete design','Export design'].includes(name)&&!await button.isVisible())
    await page.getByRole('button',{name:'More design actions',exact:true}).click();
  await button.click();
};
const older = {...legacyDocument,id:crypto.randomUUID(),name:'Earlier landing page'};
const recent = domain.readDesign({...legacyDocument,id:crypto.randomUUID(),name:'Recent studio',template:'dashboard',density:'spacious'});
const rows=()=>[
  {id:older.id,document:older,updated_at:'2026-01-01T10:00:00Z'},
  {id:recent.id,document:recent,updated_at:'2026-12-16T10:00:00Z'},
];
designs=rows();
const title=page.locator('.designs-template-controls__title');
const surface=page.locator('.designs-preview-panel .design-preview-surface');
let confirmations=0;
page.on('dialog',()=>confirmations++);
try {
  await page.goto(base); await click('View Design');
  await page.getByRole('heading',{name:'Recent studio',exact:true}).waitFor();
  assert.equal(await title.locator('..').evaluate(node=>node.closest('.designs-template-controls')!==null),true);
  assert.equal(await surface.getAttribute('data-template'),'dashboard');
  assert.equal(await surface.getAttribute('data-density'),'spacious');
  assert.equal(await surface.getAttribute('data-sizing-id'),sizingStudy.id);
  assert.equal(confirmations,0,'default restoration needs no discard confirmation');
  await page.getByRole('tab',{name:'Landing page',exact:true}).click();
  await nav.getByRole('button',{name:'Form',exact:true}).click();
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  assert.equal(await surface.getAttribute('data-template'),'landing','navigation preserves an in-progress edit');
  assert.equal(await title.textContent(),'Recent studio');
  await click('Rename design');
  let dialog=page.getByRole('dialog',{name:'Rename design',exact:true});
  const longName='A thoughtful studio with a deliberately long saved design title';
  await dialog.getByLabel('Name',{exact:true}).fill(longName);
  await dialog.getByRole('button',{name:'Rename design',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await title.textContent(),longName);
  for(const width of [1440,1100,1025]) {
    await page.setViewportSize({width,height:900});
    const geometry=await page.locator('.designs-template-controls').evaluate(node=>({
      overflow:document.documentElement.scrollWidth>innerWidth,
      parent:node.getBoundingClientRect().toJSON(),title:node.querySelector('h2').getBoundingClientRect().toJSON(),
      actions:node.querySelector('[aria-label="Design actions"]').getBoundingClientRect().toJSON(),
    }));
    assert.equal(geometry.overflow,false,`long title fits at ${width}px`);
    assert.ok(geometry.actions.right<=geometry.parent.right+1&&geometry.title.right<=geometry.parent.right+1);
    assert.ok(geometry.actions.left>=geometry.title.right-1||geometry.actions.top>=geometry.title.bottom-1,'name and actions never overlap');
    await page.screenshot({path:`${artifacts}/desktop-${width}.png`});
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('region',{name:'Design editing tools',exact:true}).waitFor();
  assert.equal(await title.count(),1,'mobile shows the same document identity once');
  assert.equal(await title.evaluate(node=>!!node.closest('.design-editing-bar')),true);
  assert.equal(await page.locator('.designs-template-controls--bottom').count(),1);
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('tab',{name:'Saved',exact:true}).click();
  await click('Open design Earlier landing page');
  assert.equal(await title.textContent(),'Earlier landing page');
  await nav.getByRole('button',{name:'Form',exact:true}).click();
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  assert.equal(await title.textContent(),'Earlier landing page','an explicit choice is preserved');
  await click('New design');
  assert.equal(await title.textContent(),'Untitled design');
  await nav.getByRole('button',{name:'Form',exact:true}).click();
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  assert.equal(await title.textContent(),'Untitled design','New remains a deliberate draft');
  designs=rows(); await page.reload(); await click('View Design');
  await page.getByRole('heading',{name:'Recent studio',exact:true}).waitFor();
  assert.equal(await surface.getAttribute('data-template'),'dashboard');
  // An explicit New choice while the library is loading wins over its response.
  holdDesigns=true; await page.reload(); await click('View Design');
  await click('New design');
  await page.waitForFunction(()=>document.querySelector('.designs-template-controls__title')?.textContent==='Untitled design');
  for(let attempt=0;!releaseDesigns&&attempt<100;attempt++) await new Promise(resolve=>setTimeout(resolve,10));
  assert.ok(releaseDesigns,'library request is pending');
  holdDesigns=false; releaseDesigns();
  await page.getByText('Loading saved designs…',{exact:true}).waitFor({state:'hidden'});
  assert.equal(await title.textContent(),'Untitled design','late library loading never overwrites a new draft');
  designs=[]; await page.reload(); await click('View Design');
  await page.getByText('Loading saved designs…',{exact:true}).waitFor({state:'hidden'});
  assert.equal(await title.textContent(),'Untitled design','an empty library still opens a usable draft');
  assert.equal(colorWrites,0); assert.equal(typeWrites,0); assert.deepEqual(errors,[]);
  console.log('PASS: desktop saved-design title, latest-by-date restoration, reload, rename, long-name layout, mobile controls, and preservation of edits, explicit choices and loading-time drafts.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
