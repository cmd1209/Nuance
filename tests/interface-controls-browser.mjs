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
const artifacts = '/private/tmp/nuance-interface-controls-review';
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
const editor = page.locator('#form-edit-panel');
async function explore(name) {
  await page.getByRole('tab', {name:'Explore',exact:true}).click();
  await click(name);
}
async function save(action, name) {
  await click(action);
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Name',{exact:true}).fill(name);
  await dialog.getByRole('button',{name:'Save study',exact:true}).click();
  await dialog.waitFor({state:'detached'});
}
async function fits(label) {
  const geometry=await editor.evaluate(node=>({
    overflow:document.documentElement.scrollWidth>innerWidth,
    controls:[...node.querySelectorAll('input,select')].filter(input=>input.getBoundingClientRect().width>0).map(input=>{
      const rect=input.getBoundingClientRect();return {left:rect.left,right:rect.right};
    }),width:innerWidth,
  }));
  assert.equal(geometry.overflow,false,`${label}: page fits`);
  assert.ok(geometry.controls.every(control=>control.left>=0&&control.right<=geometry.width),`${label}: controls fit`);
}
try {
  await page.goto(base); await enterForm(); await click('Size & Space');
  const maximum=page.getByRole('spinbutton',{name:'Max size',exact:true});
  const original=await maximum.inputValue();
  await maximum.fill('');
  await page.waitForFunction(()=>document.querySelector('[aria-label="Save Size & Space"]').disabled);
  assert.equal(await page.getByRole('button',{name:'Save Size & Space',exact:true}).isDisabled(),true);
  await maximum.fill(original);
  await page.getByRole('button',{name:'2px',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'2px',exact:true}).getAttribute('aria-pressed'),'true');
  await explore('Surface treatment');
  const tint=page.getByRole('slider',{name:'Subtle tint',exact:true});
  await tint.focus(); await tint.press('End');
  assert.equal(await tint.inputValue(),'20');
  assert.equal(await tint.locator('..').locator('output').textContent(),'20%');
  await page.getByLabel('Hero surface',{exact:true}).selectOption('accent');
  await save('Save surface treatment','Quiet surfaces');
  assert.equal(library.find(row=>row.document.name==='Quiet surfaces').document.values.subtleStrength,20);
  await explore('Gradients');
  const opacity=page.getByRole('slider',{name:'Stop 1 opacity',exact:true});
  await opacity.focus(); await opacity.press('ArrowLeft');
  assert.equal(await opacity.locator('..').locator('output').textContent(),'99%');
  assert.equal(await page.getByText('Gradient details',{exact:true}).locator('..').getAttribute('open'),null);
  await click('Add stop');
  assert.equal(await editor.getByRole('slider',{name:/Stop \d opacity/}).count(),3);
  await click('Remove stop 2');
  await page.getByLabel('Gradient type',{exact:true}).selectOption('radial');
  const center=page.getByRole('slider',{name:'Gradient x center',exact:true});
  await center.focus(); await center.press('ArrowRight');
  assert.equal(await center.locator('..').locator('output').textContent(),'51%');
  await page.getByText('Gradient details',{exact:true}).click();
  assert.match(await editor.locator('code').textContent(),/radial-gradient/);
  await page.getByText('Gradient details',{exact:true}).click();
  await save('Save gradients','Soft gradient');
  assert.equal(library.find(row=>row.document.name==='Soft gradient').document.values.x,51);
  await explore('Density');
  const sample=editor.getByRole('region',{name:'Density preview',exact:true});
  const gap=()=>sample.evaluate(node=>parseFloat(getComputedStyle(node).gap));
  const comfortable=await gap();
  await click('Compact One scale step tighter'); assert.ok(await gap()<comfortable);
  await click('Spacious One scale step roomier'); assert.ok(await gap()>comfortable);
  await save('Save density','Spacious');
  for(const width of [1440,390,320]) {
    await page.setViewportSize({width,height:900});
    for(const name of ['Size & Space','Density','Gradients','Surface treatment','Grids','Containers','Alignment','Radii','Borders','Buttons']) {
      await explore(name); await fits(`${name} at ${width}px`);
      if(['Density','Gradients','Buttons'].includes(name)) {
        await page.locator('#form-editor-heading').scrollIntoViewIfNeeded();
        await page.screenshot({path:`${artifacts}/${name.replaceAll(' ','-').toLowerCase()}-${width}-dark.png`});
      }
    }
  }
  await page.getByRole('button',{name:'Switch to light theme',exact:true}).click();
  for(const name of ['Density','Gradients','Surface treatment','Buttons']) {
    await explore(name); await fits(`${name} in light theme`);
    await page.locator('#form-editor-heading').scrollIntoViewIfNeeded();
    await page.screenshot({path:`${artifacts}/${name.replaceAll(' ','-').toLowerCase()}-320-light.png`});
  }
  await page.setViewportSize({width:1440,height:1000});
  await nav.getByRole('button',{name:'Design',exact:true}).click();
  await click('Typeface');
  const typeDialog=page.locator('.design-type-dialog');
  await typeDialog.getByRole('button',{name:'Advanced',exact:true}).click();
  await typeDialog.getByRole('button',{name:'Inter',exact:true}).click();
  const height=typeDialog.getByRole('spinbutton',{name:'Line height (multiplier)',exact:true}).first();
  await height.fill('1.5');
  await typeDialog.getByRole('spinbutton',{name:'Letter spacing (em)',exact:true}).first().fill('0.02');
  const controlSizes=await typeDialog.evaluate(node=>({
    numeric:node.querySelector('.interface-number').getBoundingClientRect().height,
    select:node.querySelector('.interface-select select').getBoundingClientRect().height,
  }));
  assert.equal(controlSizes.numeric,controlSizes.select,'numeric fields share Select height');
  await typeDialog.getByRole('button',{name:'Apply',exact:true}).click();
  await nav.getByRole('button',{name:'Form',exact:true}).click();
  await explore('Size & Space');
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await page.setViewportSize({width:390,height:844});
  const touch=await maximum.evaluate(node=>({font:parseFloat(getComputedStyle(node).fontSize),height:node.parentElement.getBoundingClientRect().height,coarse:matchMedia('(pointer: coarse)').matches}));
  assert.equal(touch.coarse,true); assert.ok(touch.font>=16); assert.ok(touch.height>=44);
  await fits('touch numeric field');
  const choices=await editor.locator('.interface-choices button').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
  assert.ok(choices.every(height=>height>=44),'choice buttons retain touch targets');
  assert.equal(colorWrites,0); assert.equal(typeWrites,0); assert.deepEqual(errors,[]);
  console.log('PASS: shared slider keyboard/value/save flows, numeric validation, density preview updates, typography controls, ten editors at desktop/mobile sizes, and touch targets.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
