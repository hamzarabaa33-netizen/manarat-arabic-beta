const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const net=require('node:net'),path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
const root=path.resolve(process.env.MIDAD_DELIVERY_DIR||'.');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function portOpen(port){
  return new Promise(resolve=>{
    const socket=net.connect(port,'127.0.0.1');
    socket.once('connect',()=>{socket.destroy();resolve(true)});
    socket.once('error',()=>resolve(false));
  });
}
(async()=>{
  for(const p of [8765,8787,8788])assert.equal(await portOpen(p),false,'Port already in use: '+p);
  const child=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',
    path.join(root,'scripts','serve-local.ps1'),'-NoBrowser'],{windowsHide:true,stdio:'ignore'});
  let browser;
  try{
    let ready=false;
    for(let i=0;i<120;i++){
      if(child.exitCode!==null)throw Error('Launcher exited '+child.exitCode);
      try{
        const response=await fetch('http://127.0.0.1:8765/');
        const health=await fetch('http://127.0.0.1:8788/health');
        if(response.ok&&health.ok&&await portOpen(8787)){
          assert.match(response.headers.get('content-security-policy'),/connect-src 'self' http:\/\/127\.0\.0\.1:8787/);
          ready=true;break;
        }
      }catch{}
      await delay(500);
    }
    assert.ok(ready,'Packaged launcher and model ready');
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:8765/#studio');
    const frame=page.frameLocator('iframe[title="الاستخراج والمساعد المحلي"]');
    await frame.locator('#task').selectOption('grading');
    await frame.locator('#aiSource').fill('تساعد القراءة على تنمية المعرفة. ويحافظ القارئ على كتبه بعناية.');
    await frame.locator('#aiContext').fill('السؤال ما أثر القراءة؟ إجابة المتعلم تنمي المعرفة. الشبكة نقطة واحدة لذكر تنمية المعرفة.');
    const responsePromise=page.waitForResponse(r=>r.url()==='http://127.0.0.1:8787/v1/suggest',{timeout:125000});
    await frame.locator('#ask').click();
    const response=await responsePromise;
    assert.equal(response.status(),200,'Live guarded inference');
    await frame.locator('#aiResult').waitFor();
    await page.waitForFunction(()=>true);
    const result=await response.json();
    assert.equal(result.needsTeacherReview,true);
    assert.ok(result.items.length>0);
    const evidence={launcher:'PASS',csp:'PASS',engine:'PASS',browserInference:response.status(),teacherReview:true};
    if(process.env.MIDAD_EVIDENCE_DIR)fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,'packaged-live.json'),JSON.stringify(evidence,null,2));
    console.log('PASS packaged launcher, CSP, real browser inference and teacher review');
  }finally{if(browser)await browser.close();child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
