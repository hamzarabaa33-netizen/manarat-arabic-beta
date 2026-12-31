const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 const context=await browser.newContext();
 try{
  const p=await context.newPage();await p.goto(url);
  await p.evaluate(()=>navigator.serviceWorker.ready);
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const cachesBefore=await p.evaluate(async()=>Promise.all((await caches.keys()).map(async k=>[k,(await (await caches.open(k)).keys()).length])));
  console.log('Caches:',cachesBefore);
  await context.setOffline(true);await p.close();
  for(const route of ['dashboard','memo','exams','bank','archive','library']){
   const tab=await context.newPage();await tab.goto(url+'/#'+route);
   await tab.locator('#boot').waitFor({state:'hidden'});
   if(['memo','exams','library'].includes(route))await tab.locator('iframe.frame:not([hidden])').waitFor();
   assert.equal(await tab.locator('#pageTitle').count(),1);await tab.close();
  }
  console.log('PASS offline navigation after closing browser tabs');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
