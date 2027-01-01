// Exercise real service-worker upgrades on one origin with synthetic stores.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:20*1024*1024,stdio:['ignore','pipe','pipe']});
const changed=new Set(git('diff','--name-only','b8a560c').toString().trim().split(/\r?\n/));
const versions=['b8a560c','bdae0c5'];
const historical=versions.map(rev=>{
  const result=new Map();
  for(const file of changed)try{result.set(file,git('show',rev+':'+file))}catch{result.set(file,null)}
  return result;
});
let phase=0;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  try{
    let file=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
    const full=path.resolve(root,file);
    if(!full.startsWith(root+path.sep)){res.writeHead(403).end();return}
    const data=phase<2&&historical[phase].has(file)?historical[phase].get(file):fs.readFileSync(full);
    if(!data){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404).end()}
});
async function main(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext();
  try{
    const page=await context.newPage();await page.goto(url);
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.evaluate(async()=>{
      localStorage.setItem('almanara-v02-saves','[{"title":"مذكرة اختبار قديمة"}]');
      localStorage.setItem('manara_exam_docs_v024','[{"title":"فرض اختبار قديم"}]');
      await MidadStorage.books.put([{id:'synthetic-old',title:'كتاب اختباري'}]);
    });
    async function upgrade(next,version){
      phase=next;
      await page.evaluate(async()=>{
        const reg=await navigator.serviceWorker.getRegistration();
        const changed=new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('controller change timeout')),120000);
          navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve()},{once:true});
        });
        await reg.update();await changed;
      });
      const keys=await page.evaluate(()=>caches.keys());
      assert.ok(keys.some(k=>k.endsWith(version)),JSON.stringify(keys));
      await page.reload();await page.locator('#boot').waitFor({state:'hidden'});
      const saved=await page.evaluate(async()=>({memo:localStorage.getItem('almanara-v02-saves'),
        exam:localStorage.getItem('manara_exam_docs_v024'),books:await MidadStorage.books.all()}));
      assert.ok(saved.memo.includes('مذكرة اختبار قديمة'));
      assert.ok(saved.exam.includes('فرض اختبار قديم'));
      assert.equal(saved.books.filter(x=>x.id==='synthetic-old').length,1);
    }
    const currentCache=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/const CACHE=PREFIX\+'([^']+)'/)?.[1];
    if(!currentCache)throw Error('Current cache version not found');
    await upgrade(1,'2027-06');await upgrade(2,currentCache);
    const checks=await page.evaluate(async()=>{
      const backup=await MidadStorage.backup(localStorage);
      backup.data.local['midad-synthetic-new']='new';
      backup.data.books.push({id:'synthetic-new',title:'كتاب جديد'});
      backup.sha256=await MidadStorage.digest(backup.data);
      const cancelled=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>false);
      const untouched=localStorage.getItem('midad-synthetic-new')===null&&(await MidadStorage.books.all()).length===1;
      const first=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>true);
      const second=await MidadStorage.restore(backup,localStorage,undefined,undefined,()=>true);
      const books=await MidadStorage.books.all();
      localStorage.setItem('manara_print_job_v023',JSON.stringify({schema:'manara-a4-v1',
        blocks:[{kind:'title',text:'ورقة اختبار تجريبية'}],correctionBlocks:[],includeCorrection:false}));
      await MidadStorage.journal.put({before:{local:{'midad-synthetic-partial':null},books}});
      localStorage.setItem('midad-synthetic-partial','partial');
      await MidadStorage.books.put([{id:'partial'}]);
      return {cancelled,untouched,first,second};
    });
    assert.equal(checks.cancelled,null);assert.equal(checks.untouched,true);
    assert.deepEqual(checks.first,{keys:1,books:1});assert.deepEqual(checks.second,{keys:0,books:0});
    await page.reload();
    await page.waitForFunction(()=>localStorage.getItem('midad-synthetic-partial')===null);
    assert.equal(await page.evaluate(async()=>(await MidadStorage.books.all()).some(b=>b.id==='partial')),false);
    await context.setOffline(true);await page.close();
    const tab=await context.newPage();
    for(const route of ['dashboard','memo','exams','print','bank','grade','resources','archive','library','settings','splash']){
      console.log('Offline route:',route);
      await tab.goto(url+'/#'+route);
      await tab.locator('#boot').waitFor({state:'hidden'});await tab.locator('#pageTitle').waitFor({state:'attached'});
      if(['memo','exams','print','grade','resources','library'].includes(route))
        await tab.locator('iframe.frame:not([hidden])').waitFor({timeout:12000}).catch(async e=>{
          console.error('Route diagnostic',route,await tab.evaluate(()=>({title:document.title,
            hash:location.hash,heading:document.querySelector('#pageTitle')?.textContent,
            frames:[...document.querySelectorAll('iframe')].map(f=>({src:f.src,hidden:f.hidden}))})));throw e
        });
    }
    await tab.close();
    console.log('PASS 2027-05 → 2027-06 → '+currentCache+', stores, cancellation, deduplication, interrupted recovery, offline routes');
  }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1});
