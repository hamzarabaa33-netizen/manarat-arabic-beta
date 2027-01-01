const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
if(!process.env.MIDAD_OLD_DELIVERY)throw Error('Set MIDAD_OLD_DELIVERY to the unpacked 09 delivery');
const old=path.resolve(process.env.MIDAD_OLD_DELIVERY),root=path.resolve(__dirname,'..');
let current=false;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
  '.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  try{
    const file=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
    const base=current?root:old,full=path.resolve(base,file);
    if(!full.startsWith(base+path.sep))return res.writeHead(403).end();
    const bytes=fs.readFileSync(full);
    res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404).end()}
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext(),page=await context.newPage();
  try{
    await page.goto(url+'/#memo');await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.ok((await page.evaluate(()=>caches.keys())).some(k=>k.endsWith('2027-09')));
    const memo=page.frameLocator('iframe[title="محرر المذكرات"]');
    await memo.locator('#generateBtn').click();await page.locator('#memoSave').click();
    const prior=await page.evaluate(async()=>{
      await MidadStorage.books.put([{id:'upgrade-book',title:'كتاب اصطناعي',pages:[{number:1,text:'نص تجريبي'}]}]);
      localStorage.setItem('manara_exam_docs_v024','[{"title":"فرض اصطناعي"}]');
      localStorage.setItem('almanara-v02-settings','{"teacher":"أستاذ تجريبي"}');
      await caches.open('unrelated-cache');return localStorage.getItem('almanara-v02-saves');
    });
    assert.ok(prior);current=true;
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const changed=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('controller change timeout')),120000);
        navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve()},{once:true});
      });
      await reg.update();await changed;
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    const keys=await page.evaluate(()=>caches.keys());
    assert.ok(keys.some(k=>k.endsWith('2027-11.1'))&&!keys.some(k=>k.endsWith('2027-09'))&&keys.includes('unrelated-cache'));
    await page.reload();await page.locator('#boot').waitFor({state:'hidden'});
    const checked=await page.evaluate(async()=>{
      const backup=await MidadStorage.backup(localStorage);
      const cancel=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>false);
      const duplicate=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>true);
      return {memo:localStorage.getItem('almanara-v02-saves'),books:await MidadStorage.books.all(),
        exam:localStorage.getItem('manara_exam_docs_v024'),settings:localStorage.getItem('almanara-v02-settings'),cancel,duplicate};
    });
    assert.equal(checked.memo,prior);assert.equal(checked.books.filter(b=>b.id==='upgrade-book').length,1);
    assert.match(checked.exam,/فرض اصطناعي/);assert.match(checked.settings,/أستاذ تجريبي/);
    assert.equal(checked.cancel,null);assert.deepEqual(checked.duplicate,{keys:0,books:0});
    await context.setOffline(true);await page.goto(url+'/#studio');
    const studio=page.frameLocator('iframe[title="الاستخراج والمساعد المحلي"]');
    await studio.locator('#ocrFile').waitFor();
    const image=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=900;c.height=240;const x=c.getContext('2d');
      x.fillStyle='white';x.fillRect(0,0,900,240);x.fillStyle='black';x.font='48px Tahoma';
      x.fillText('القراءة غذاء العقل',100,120);return c.toDataURL().split(',')[1];
    });
    await studio.locator('#ocrFile').setInputFiles({name:'offline.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
    await studio.locator('#extract').click();await studio.locator('#review').waitFor({state:'visible',timeout:120000});
    assert.ok((await studio.locator('#reviewText').inputValue()).trim().length>4);
    await page.goto(url+'/#memo');await memo.locator('#listeningPlan').count();
    console.log('PASS actual 09 → 10 cache, localStorage, IndexedDB, restore cancellation, deduplication and offline routes');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
