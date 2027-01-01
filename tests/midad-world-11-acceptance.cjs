const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
if(!process.env.MIDAD_OLD_DELIVERY)throw Error('Set MIDAD_OLD_DELIVERY to the unpacked 10 delivery');
const old=path.resolve(process.env.MIDAD_OLD_DELIVERY);
let current=false;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  try{
    const file=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
    const base=current?root:old,full=path.resolve(base,file);
    if(!full.startsWith(base+path.sep))return res.writeHead(403).end();
    const bytes=fs.readFileSync(full);
    res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});
    res.end(bytes);
  }catch{res.writeHead(404).end()}
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage();
  page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const frame=page.frameLocator('iframe[title="محرر المذكرات"]');
  const results=[];
  try{
    await page.goto(url+'/#memo');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.ok((await page.evaluate(()=>caches.keys())).some(k=>k.endsWith('2027-10')));
    await frame.locator('#generateBtn').click();await page.locator('#memoSave').click();
    const prior=await page.evaluate(async()=>{
      await MidadStorage.books.put([{id:'world11-old',title:'كتاب اختبار سابق',pages:[{number:1,text:'نص اصطناعي'}]}]);
      localStorage.setItem('almanara-v02-settings','{"teacher":"أستاذ اختبار"}');
      await caches.open('world11-unrelated');
      return localStorage.getItem('almanara-v02-saves');
    });
    assert.ok(prior);current=true;
    await page.evaluate(async()=>{
      const changed=new Promise((resolve,reject)=>{
        const t=setTimeout(()=>reject(Error('controller timeout')),120000);
        navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(t);resolve()},{once:true});
      });
      await (await navigator.serviceWorker.getRegistration()).update();await changed;
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    const cachesNow=await page.evaluate(()=>caches.keys());
    assert.ok(cachesNow.some(k=>k.endsWith('2027-11.1'))&&!cachesNow.some(k=>k.endsWith('2027-10')));
    assert.ok(cachesNow.includes('world11-unrelated'));
    await page.reload();await page.locator('#boot').waitFor({state:'hidden'});
    const oldData=await page.evaluate(async()=>({memos:localStorage.getItem('almanara-v02-saves'),
      settings:localStorage.getItem('almanara-v02-settings'),books:await MidadStorage.books.all()}));
    assert.equal(oldData.memos,prior);assert.match(oldData.settings,/أستاذ اختبار/);
    assert.ok(oldData.books.some(b=>b.id==='world11-old'));
    await context.setOffline(true);
    await frame.locator('#levelSelect').selectOption('4m');
    await frame.locator('#segmentSelect').selectOption('4');
    const ids=await frame.locator('#contentSelect option[value^="world4-"]').evaluateAll(a=>a.map(x=>x.value));
    assert.equal(new Set(ids).size,19);
    for(const [i,id] of ids.entries()){
      await frame.locator('#levelSelect').selectOption('4m');
      await frame.locator('#segmentSelect').selectOption('4');
      await frame.locator('#contentSelect').selectOption(id);
      await frame.locator('#generateBtn').click();
      const title=await frame.locator('#docTitle').innerText();
      if(i===0)assert.match(title,/مفاخر الأجناس/);
      const mark=' تعديل اختباري '+(i+1);
      await frame.locator('[data-row="1"][data-col="1"]').fill(mark);
      await page.locator('#memoSave').click();
      const saved=await page.evaluate(({id,mark})=>{
        const a=JSON.parse(localStorage.getItem('almanara-v02-saves')||'[]');
        return a.find(x=>x.state?.sourceType==='world4'&&JSON.stringify(x.state).includes(mark.trim()));
      },{id,mark});
      assert.ok(saved,'saved '+id);
      await page.goto(url+'/#archive');
      await page.reload();
      await page.locator('.open-doc[data-id="'+saved.id+'"]').click();
      await frame.locator('#docTitle').waitFor();
      assert.match(await frame.locator('[data-row="1"][data-col="1"]').innerText(),new RegExp(mark.trim()));
      for(const [button,ext,signature] of [['exportWord','docx','PK'],['exportPdf','pdf','%PDF']]){
        const pending=page.waitForEvent('download',{timeout:30000});
        await frame.locator('#'+button).click();
        const dl=await pending,buf=fs.readFileSync(await dl.path());
        assert.equal(buf.subarray(0,signature.length).toString(),signature,ext+' '+id);
        if(process.env.MIDAD_WORLD_OUT){
          fs.mkdirSync(process.env.MIDAD_WORLD_OUT,{recursive:true});
          fs.writeFileSync(path.join(process.env.MIDAD_WORLD_OUT,String(i+1).padStart(2,'0')+'.'+ext),buf);
        }
      }
      results.push({id,title,editSaveRestore:'PASS',docx:'PASS',pdf:'PASS'});
      console.log('PASS',id,title);
    }
    assert.deepEqual(errors,[]);
    if(process.env.MIDAD_EVIDENCE_DIR){
      fs.mkdirSync(process.env.MIDAD_EVIDENCE_DIR,{recursive:true});
      fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,'acceptance.json'),
        JSON.stringify({upgrade:'10-to-11',offline:true,previousData:'PASS',unrelatedCache:'PASS',lessons:results},null,2));
    }
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
