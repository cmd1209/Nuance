// Interaction-state checks use synthetic account data and intercepted external requests.
// Local-only browser validation. All external account traffic is intercepted.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
const { chromium } = await import(process.env.NUANCE_PLAYWRIGHT_MODULE || 'playwright');
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const temporary = await mkdtemp(join(tmpdir(), 'nuance-buttons-fixtures-'));
await build({ stdin: { contents: `export * from './src/nuance/export/designModel'; export * from './src/nuance/export/designFormats'; export * from './src/nuance/domain/composition'; export * from './src/nuance/domain/wada'; export * from './src/nuance/domain/typefaces'; export * from './src/nuance/domain/formStudies'; export * from './src/nuance/domain/sizing'; export * from './src/nuance/domain/interactions'; export * from './src/nuance/domain/buttons'; export * from './src/nuance/domain/spacing'; export * from './src/nuance/domain/radii'; export * from './src/nuance/domain/borders'; export * from './src/nuance/domain/designs'; export * from './src/nuance/domain/colorSpectrum';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile: join(temporary, 'fixtures.mjs') });
const domain = await import(pathToFileURL(join(temporary, 'fixtures.mjs')).href);
const base = process.env.NUANCE_BASE_URL || 'http://127.0.0.1:5178';
const artifacts = '/private/tmp/nuance-studio-review';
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
const errors = []; let writes = 0;
page.on('request', request => { if (!['GET','OPTIONS'].includes(request.method())) writes++; });
page.on('pageerror', error => errors.push(error.message));
const composition = domain.editorComposition(domain.historicalComposition(domain.WADA_PALETTES[0]));
const font = domain.TYPEFACES[0];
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





try {
  await page.goto(base);
  await page.getByRole('button',{name:'View Design',exact:true}).click();
  const trigger=page.getByRole('button',{name:'More design actions',exact:true});
  const exportAction=page.getByRole('button',{name:'Export design',exact:true});
  const openExport=async()=>{await trigger.click();await exportAction.click();};
  await trigger.click();
  await page.getByRole('button',{name:'New design',exact:true}).click();
  await trigger.click();
  assert.equal(await exportAction.isDisabled(),true);
  await page.keyboard.press('Escape');
  await choose('Color palette'); await choose('Typeface'); await choose('Size & Space configuration');
  await choose('Buttons configuration'); await choose('Radii configuration'); await choose('Borders configuration');
  await trigger.click();
  assert.equal(await exportAction.isEnabled(),true);
  await exportAction.click(); await page.keyboard.press('Escape');
  assert.equal(await trigger.evaluate(node=>node===document.activeElement),true);
  const paths={};
  for(const format of ['css','tailwind','tokens','project']) {
    await openExport();
    const dialog=page.getByRole('dialog',{name:'Export design',exact:true});
    await dialog.getByLabel('Name',{exact:true}).fill('Studio export');
    await dialog.getByLabel('Format',{exact:true}).selectOption(format);
    const event=page.waitForEvent('download');
    await dialog.getByRole('button',{name:'Download',exact:true}).click();
    const download=await event; paths[format]=join(temporary,download.suggestedFilename());
    await download.saveAs(paths[format]);
  }
  const projectDocument=JSON.parse(await readFile(paths.project,'utf8'));
  domain.readDesign(projectDocument);
  assert.equal(projectDocument.name,'Studio export');
  assert.equal(JSON.stringify(projectDocument).includes(user.email),false);
  const tokens=JSON.parse(await readFile(paths.tokens,'utf8'));
  assert.equal(tokens.button.variant.primary.fill.$value,'{color.accent}');
  const {spawnSync}=await import('node:child_process');
  for(const format of ['css','tailwind']) {
    assert.equal(spawnSync('unzip',['-t',paths[format]]).status,0);
    const folder=join(temporary,format); await mkdir(folder);
    assert.equal(spawnSync('unzip',['-q',paths[format],'-d',folder]).status,0);
  }
  const model=domain.createDesignExportModel(projectDocument);
  const css=(await readFile(join(temporary,'css','tokens.css'),'utf8')).replace(/@import[^;]+;/g,'')+await readFile(join(temporary,'css','buttons.css'),'utf8');
  const standaloneContext=await browser.newContext();
  await standaloneContext.route('**/*',route=>route.abort());
  const standalone=await standaloneContext.newPage();
  await standalone.setContent(`<style>${css}</style><main class="nuance-system"><button class="nuance-button nuance-button--primary"><span class="nuance-button__content">Continue</span></button></main>`);
  const values=await standalone.locator('button').evaluate(node=>{const s=getComputedStyle(node); return {fill:s.backgroundColor,padding:s.paddingLeft,height:s.minHeight,font:s.fontSize};});
  const tokenValue=path=>model.tokens.find(token=>token.path===path).value;
  const rgb=hex=>`rgb(${[1,3,5].map(index=>parseInt(hex.slice(index,index+2),16)).join(', ')})`;
  assert.equal(values.fill,rgb(tokenValue('button.variant.primary.fill')));
  assert.equal(values.padding,`${tokenValue('button.size.medium.padding-x')}px`);
  assert.equal(values.height,`${tokenValue('button.size.medium.height')}px`);
  await standalone.locator('button').hover();
  assert.equal(await standalone.locator('button').evaluate(n=>getComputedStyle(n).backgroundColor),rgb(tokenValue('button.variant.primary.hover')));
  await standalone.locator('button').evaluate(n=>{n.disabled=true;});
  assert.equal(await standalone.locator('button').evaluate(n=>getComputedStyle(n).opacity),String(tokenValue('state.disabled-opacity')));
  await standalone.locator('button').evaluate(n=>{n.disabled=false;n.setAttribute('aria-busy','true');});
  assert.equal(await standalone.locator('.nuance-button__content').evaluate(n=>getComputedStyle(n).opacity),'0');
  assert.equal(await standalone.locator('button').evaluate(n=>getComputedStyle(n,'::after').content),'""');
  await standalone.locator('button').evaluate(n=>{n.removeAttribute('aria-busy');n.blur();});
  await standalone.keyboard.press('Tab');
  assert.equal(await standalone.locator('button').evaluate(n=>getComputedStyle(n).outlineWidth),`${tokenValue('state.focus-width')}px`);
  await standaloneContext.close();
  assert.equal(writes,0,'export must not write account data');
  await page.bringToFront(); await page.setViewportSize({width:320,height:780});
  await page.screenshot({path:join(artifacts,'export-mobile-before.png')});
  await openExport();
  const box=await page.getByRole('dialog',{name:'Export design',exact:true}).boundingBox();
  assert.ok(box.x>=0 && box.x+box.width<=321);
  await page.screenshot({path:join(artifacts,'export-mobile.png')});
  assert.deepEqual(errors,[]);
  // Feed the actual downloaded Tailwind files to an independently installed v4 compiler.
  const tailwindRoot=process.env.NUANCE_TAILWIND_ROOT || '/private/tmp/nuance-export-checks';
  const compileFolder=join(tailwindRoot,'fixture'); await mkdir(compileFolder,{recursive:true});
  for(const file of domain.createExportFiles(model,'tailwind')) await writeFile(join(compileFolder,file.name),file.content);
  const {compile}=await import(pathToFileURL(join(tailwindRoot,'node_modules/@tailwindcss/node/dist/index.mjs')).href);
  const compiler=await compile(await readFile(join(compileFolder,'tailwind.css'),'utf8'),{base:compileFolder,onDependency(){}});
  const compiled=compiler.build(['bg-nuance-accent','p-nuance-size-1','rounded-nuance-control','font-nuance-body']);
  for(const name of ['bg-nuance-accent','p-nuance-size-1','rounded-nuance-control','font-nuance-body']) assert.ok(compiled.includes(`.${name}`),name);
  const utilityContext=await browser.newContext(); await utilityContext.route('**/*',route=>route.abort());
  const utilityPage=await utilityContext.newPage();
  await utilityPage.setContent(`<style>${compiled}</style><div class="bg-nuance-accent p-nuance-size-1 rounded-nuance-control font-nuance-body">Test</div>`);
  const utility=await utilityPage.locator('div').evaluate(n=>{const s=getComputedStyle(n);return {fill:s.backgroundColor,padding:s.paddingTop,radius:s.borderRadius};});
  assert.equal(utility.fill,rgb(tokenValue('color.accent')));
  assert.equal(utility.padding,`${tokenValue('size.size-1')}px`);
  assert.equal(utility.radius,`${tokenValue('radius.control')}px`);
  await utilityContext.close();
  console.log('PASS: four local downloads, ZIP integrity, portable project/tokens, standalone CSS, Tailwind v4 compilation, focus, mobile and no account writes.');
} finally { await browser.close(); await rm(temporary,{recursive:true,force:true}); }
