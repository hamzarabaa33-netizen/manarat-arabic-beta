const {chromium}=require('playwright'),{spawn}=require('node:child_process');
const net=require('node:net'),path=require('node:path'),assert=require('node:assert/strict');
if(!process.env.MIDAD_DELIVERY_DIR)throw Error('Set MIDAD_DELIVERY_DIR');
(async()=>{
  const root=path.resolve(process.env.MIDAD_DELIVERY_DIR);
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  const child=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',
    path.join(root,'scripts','serve-local.ps1'),'-Port',String(port),'-NoBrowser'],{windowsHide:true,stdio:'ignore'});
  let browser;
  try{
    const url='http://127.0.0.1:'+port;
    let ready=false;
    for(let i=0;i<120;i++){
      if(child.exitCode!==null)throw Error('Launcher exited '+child.exitCode);
      try{if((await fetch(url)).ok){ready=true;break}}catch{}
      await new Promise(r=>setTimeout(r,250));
    }
    assert.ok(ready,'launcher ready');
    assert.equal((await fetch(url+'/.git/config')).status,404);
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const context=await browser.newContext(),page=await context.newPage();
    await page.goto(url);await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.evaluate(()=>localStorage.setItem('midad-smoke-v1','synthetic'));
    await context.setOffline(true);
    for(const route of ['memo','exams','library','settings']){
      await page.goto(url+'/#'+route);await page.locator('#boot').waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>localStorage.getItem('midad-smoke-v1')),'synthetic');
    }
    if(process.env.MIDAD_CHECK_LISTENING==='1'){
      await page.goto(url+'/#memo');
      const memo=page.frameLocator('iframe[title="محرر المذكرات"]');
      await memo.locator('#contentSelect').selectOption('oral');
      await memo.locator('#sourceText').fill('سند اختبار محلي.');
      await memo.locator('#listeningPlan').selectOption('guided');
      await memo.locator('#guidanceRef').fill('مرجع اختبار');
      await memo.locator('#generateBtn').click();await page.locator('#memoSave').click();
      await page.reload();
      assert.match(await memo.locator('#memoTableBody').innerText(),/مرجع اختبار/);
      assert.match(await memo.locator('#listeningBody').textContent(),/سند اختبار محلي/);
    }
    console.log('PASS packaged Windows launcher, private-path denial, offline routes and storage');
  }finally{if(browser)await browser.close();child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
