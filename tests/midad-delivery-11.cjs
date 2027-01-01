const {chromium}=require('playwright'),{spawn}=require('node:child_process');
const net=require('node:net'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
if(!process.env.MIDAD_DELIVERY_DIR)throw Error('Set MIDAD_DELIVERY_DIR');
(async()=>{
  const root=path.resolve(process.env.MIDAD_DELIVERY_DIR);
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  const child=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',
    path.join(root,'scripts','serve-local.ps1'),'-Port',String(port),'-NoBrowser','-NoAI'],
    {windowsHide:true,stdio:'ignore'});
  let browser;
  try{
    const url='http://127.0.0.1:'+port;
    let ready=false;
    for(let i=0;i<120;i++){
      if(child.exitCode!==null)throw Error('Launcher exited '+child.exitCode);
      try{if((await fetch(url)).ok){ready=true;break}}catch{}
      await new Promise(r=>setTimeout(r,250));
    }
    assert.ok(ready,'Windows launcher');
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const context=await browser.newContext(),page=await context.newPage();
    await page.goto(url+'/?midadLesson=world4-1#memo');
    const frame=page.frameLocator('iframe[title="محرر المذكرات"]');
    await frame.locator('#docTitle').filter({hasText:'مفاخر الأجناس'}).waitFor({timeout:60000});
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);await page.reload();
    await frame.locator('#docTitle').filter({hasText:'مفاخر الأجناس'}).waitFor();
    await frame.locator('[data-row="1"][data-col="1"]').fill('تعديل محلي دون اتصال');
    await page.locator('#memoSave').click();
    assert.ok(await page.evaluate(()=>localStorage.getItem('almanara-v02-saves')?.includes('تعديل محلي دون اتصال')));
    if(process.env.MIDAD_EVIDENCE_DIR)fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,'delivery-smoke.json'),
      JSON.stringify({windowsLauncher:'PASS',noAI:true,lesson:'world4-1',offlineReload:'PASS',save:'PASS'},null,2));
    console.log('PASS Windows delivery, no AI, selected lesson, offline reload and save');
  }finally{if(browser)await browser.close();child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
