// Isolated upgrade fixture for the memo screen only. Full manifest tested separately.
const {chromium}=require('playwright');
const {serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
async function main(){
  const {server,url}=await serve();
  let browser;
  const original=server.listeners('request')[0];
  const files=['docs/brand-2027/clean/symbol-gold.png','docs/brand-2027/clean/icon-192.png','./','index.html','memo-editor.html','midad-app.js','midad-storage.js','midad-local-policy.js','midad-lesson-stages.js','midad-templates-10.js','midad-world-4m.js','midad-memo-handoff.js','midad.css','midad-embed.css'];
  server.removeListener('request',original);
  let upgrade=false;
  const worker=require('node:fs').readFileSync(require.resolve('../sw.js'),'utf8');
  server.on('request',(req,res)=>{
    if(req.url==='/sw.js'){
      res.setHeader('Content-Type','application/javascript');
      res.setHeader('Cache-Control','no-store');
      res.end(upgrade?worker:worker.replace('2027-11.1','2027-11'));
      return;
    }
    if(req.url!=='/midad-precache.js')return original(req,res);
    res.setHeader('Content-Type','application/javascript');
    res.end('self.MIDAD_FILES='+JSON.stringify(files));
  });
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const context=await browser.newContext();
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(12000);
    await page.goto(url+'/memo-editor.html');
    await page.locator('#contentSelect').selectOption('oral');
    await page.locator('#listeningPlan').selectOption('guided');
    await page.locator('#sourceText').fill('سند مؤقت لاختبار العمل دون اتصال');
    await page.locator('#guidanceRef').fill('مراجعة محلية');
    await page.locator('#generateBtn').click();
    await page.locator('#listeningText summary').waitFor();
    await page.waitForFunction(async()=>navigator.serviceWorker.controller&&(await caches.keys()).some(k=>k.endsWith('2027-11')));
    await page.evaluate(()=>caches.open('other-app').then(()=>true));
    upgrade=true;
    await page.evaluate(async()=>{
      const switched=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true}));
      await (await navigator.serviceWorker.ready).update();
      await switched;
    });
    await page.waitForFunction(async()=>{
      const names=await caches.keys();
      return names.some(k=>k.endsWith('2027-11.1'))&&!names.some(k=>k.endsWith('2027-11'));
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await context.setOffline(true);
    await page.goto(url+'/#memo');
    const f=page.frameLocator('iframe.frame:not([hidden])');
    await f.locator('#listeningText summary').waitFor();
    await page.reload();
    await f.locator('#listeningText summary').waitFor();
    assert.match(await f.locator('#memoTableBody').innerText(),/مراجعة محلية/);
    assert.match(await f.locator('#listeningBody').textContent(),/سند مؤقت/);
    await f.locator('#levelSelect').selectOption('4m');
    await f.locator('#segmentSelect').selectOption('4');
    await f.locator('#contentSelect').selectOption('world4-4');
    await f.locator('#generateBtn').click();
    assert.match(await f.locator('#docTitle').innerText(),/الجملة الواقعة/);
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('almanara-v02-saves')).some(x=>x.state.listeningSource.includes('سند مؤقت'))));
    const names=await page.evaluate(()=>caches.keys());
    assert.ok(names.includes('other-app')&&!names.some(k=>k.endsWith('2027-11')));
    console.log('PASS memo offline reload and scoped cache replacement');
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
