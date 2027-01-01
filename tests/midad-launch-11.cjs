const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const {server,url}=await serve();
  let current=!process.env.MIDAD_OLD_DELIVERY;
  if(!current){
    const original=server.listeners('request')[0],old=path.resolve(process.env.MIDAD_OLD_DELIVERY);
    server.removeListener('request',original);
    server.on('request',(req,res)=>{
      if(current)return original(req,res);
      try{
        const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
        const full=path.resolve(old,name);if(!full.startsWith(old+path.sep))return res.writeHead(403).end();
        const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
          '.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
        const bytes=fs.readFileSync(full);
        res.writeHead(200,{'content-type':types[path.extname(full)]||'application/octet-stream','cache-control':'no-store'});
        res.end(bytes);
      }catch(e){console.log('Old fixture missing',req.url);res.writeHead(404).end()}
    });
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage();
  page.on('pageerror',e=>console.log('Page error',e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('Console',m.text().slice(0,250))});
  try{
    await page.goto(url+'/#memo');
    console.log('Initial memo page loaded');
    const f=page.frameLocator('iframe[title="محرر المذكرات"]');
    await f.locator('#docTitle').fill('مسودة اختبار سابقة');
    await page.locator('#memoSave').click();
    if(!current){
      await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,
        new Promise((_,reject)=>setTimeout(()=>reject(Error('Old worker not ready')),25000))]));
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
      console.log('Old worker ready');
      current=true;
    }
    await page.goto(url+'/?midadLesson=world4-1#memo');
    console.log('Lesson link navigated');
    try{await f.locator('#docTitle').filter({hasText:'مفاخر الأجناس'}).waitFor({timeout:12000})}
    catch(e){console.log('Launch diagnostics',page.url(),page.frames().map(f=>f.url()),
      await page.title(),await page.locator('body').innerText().then(s=>s.slice(0,300)));throw e}
    assert.equal(await f.locator('#levelSelect').inputValue(),'4m');
    assert.equal(await f.locator('#segmentSelect').inputValue(),'4');
    assert.equal(await f.locator('#contentSelect').inputValue(),'world4-1');
    assert.equal(new URL(page.url()).search,'');
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('almanara-v02-saves')).some(x=>x.state.title==='مسودة اختبار سابقة')));
    console.log('PASS local launch link, selected lesson and previous draft preserved');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
