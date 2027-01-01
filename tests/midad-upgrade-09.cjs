// Full-manifest upgrade from the actual 06 commit on one isolated origin.
const {chromium}=require('playwright'),{execFileSync}=require('node:child_process');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),old='a7d12de';
const oldDelivery=process.env.MIDAD_OLD_DELIVERY?path.resolve(process.env.MIDAD_OLD_DELIVERY):null;
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:20*1024*1024,stdio:['ignore','pipe','pipe']});
const changed=oldDelivery?[]:git('diff','--name-only',old).toString().trim().split(/\r?\n/);
const previous=new Map(changed.map(file=>{
  try{return [file,git('show',old+':'+file)]}catch{return [file,null]}
}));
let current=false;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  try{
    const file=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
    const full=path.resolve(root,file);
    if(!full.startsWith(root+path.sep)){res.writeHead(403).end();return}
    let data;
    if(!current&&oldDelivery){
      const prior=path.resolve(oldDelivery,file);
      if(!prior.startsWith(oldDelivery+path.sep)){res.writeHead(403).end();return}
      data=fs.readFileSync(prior);
    }else data=!current&&previous.has(file)?previous.get(file):fs.readFileSync(full);
    if(!data){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(data);
  }catch{res.writeHead(404).end()}
});
async function main(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({acceptDownloads:true});
  try{
    const page=await context.newPage();await page.goto(url+'/#memo');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.ok((await page.evaluate(()=>caches.keys())).some(k=>k.endsWith('2027-07')));
    const memo=page.frameLocator('iframe[title="محرر المذكرات"]');
    await memo.locator('#generateBtn').click();await page.locator('#memoSave').click();
    const before=await page.evaluate(async()=>{
      localStorage.setItem('manara_exam_docs_v024','[{"title":"فرض تجريبي محفوظ"}]');
      await MidadStorage.books.put([{id:'old-book',title:'كتاب تجريبي'}]);
      await caches.open('unrelated-cache');
      return localStorage.getItem('almanara-v02-saves');
    });
    assert.ok(before&&JSON.parse(before).length);
    current=true;
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const switched=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('controller change timeout')),120000);
        navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve()},{once:true});
      });
      await reg.update();await switched;
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    const keys=await page.evaluate(()=>caches.keys());
    assert.ok(keys.some(k=>k.endsWith('2027-09'))&&!keys.some(k=>k.endsWith('2027-07'))&&keys.includes('unrelated-cache'));
    await page.reload();await page.locator('#boot').waitFor({state:'hidden'});
    const check=await page.evaluate(async()=>{
      const saved=localStorage.getItem('almanara-v02-saves'),books=await MidadStorage.books.all();
      const backup=await MidadStorage.backup(localStorage);
      const cancelled=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>false);
      const duplicate=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>true);
      return {saved,books,cancelled,duplicate,exam:localStorage.getItem('manara_exam_docs_v024')};
    });
    assert.equal(check.saved,before);assert.equal(check.books.filter(b=>b.id==='old-book').length,1);
    assert.match(check.exam,/فرض تجريبي محفوظ/);assert.equal(check.cancelled,null);
    assert.deepEqual(check.duplicate,{keys:0,books:0});
    await context.setOffline(true);await page.goto(url+'/#memo');
    await memo.locator('#contentSelect').selectOption('oral');
    await memo.locator('#sourceText').fill('سند استماع تجريبي محفوظ محليًا.');
    await memo.locator('#sourceAttribution').fill('مصدر تجريبي');
    await memo.locator('#listeningPlan').selectOption('guided');
    await memo.locator('#guidanceRef').fill('مرجع تجريبي');
    await memo.locator('#generateBtn').click();
    assert.match(await memo.locator('#memoTableBody').innerText(),/مرجع تجريبي/);
    await page.locator('#memoSave').click();await page.reload();
    assert.match(await memo.locator('#listeningBody').textContent(),/سند استماع تجريبي/);
    console.log('PASS full 06 → 09 upgrade, localStorage, IndexedDB, restore cancellation, deduplication, offline guided memo');
  }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1});
