const {chromium}=require('playwright');
const {serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
async function main(){
  const {server,url}=await serve();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    for(const route of ['memo','library','splash']){
      await page.goto(url+'/#'+route);
      await page.locator('#boot').waitFor({state:'hidden'});
      const frame=page.frameLocator('iframe.frame:not([hidden])');
      if(route==='library'){
        await frame.locator('#bookFile').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('كتاب تدريبي عن الأدب العربي والتعاون في المدرسة. '.repeat(40))});
        await frame.locator('#bookTitle').fill('كِتاب تدريبي');
        await frame.locator('#bookPublisher').fill('دار الاختبار');
        await frame.locator('#importBook').click();
        await frame.locator('.book').first().waitFor();
      }
      for(const width of [360,390,412,768,1024,1440]){
        await page.setViewportSize({width,height:width<768?800:900});
        for(const theme of ['light','dark']){
          if(await page.locator('html').getAttribute('data-theme')!==theme)
            await page.evaluate(()=>document.querySelector('#themeToggle').click());
          if(route==='memo'){
            const panel=frame.locator('#selectionArea'), paper=frame.locator('#paper');
            await panel.waitFor();
            const before=await paper.boundingBox();
            await page.locator('#memoFocus').click();
            await panel.waitFor({state:'hidden'});
            assert.ok(await page.locator('#memoAssist').isHidden());
            assert.ok((await paper.boundingBox()).y<before.y);
            await page.locator('#memoFocus').click();
            await panel.waitFor();
          }else if(route==='library'){
            await page.getByRole('button',{name:'كتبي المفهرسة',exact:true}).click();
            const input=frame.locator('#bookFilter');
            assert.ok(await input.evaluate(el=>el===document.activeElement));
            for(const [term,count] of [['كتاب',1],['الاختبار',1],['غير موجود',0],['',1]]){
              await input.fill(term);
              assert.equal(await frame.locator('#bookList .book:visible').count(),count);
            }
          }else{
            const img=page.locator('.splash img');
            await img.evaluate(el=>el.decode());
            const a=await img.boundingBox(),b=await page.locator('.splash-actions').boundingBox();
            assert.ok(a.y+a.height<=b.y+1 && b.y+b.height<=page.viewportSize().height+1,JSON.stringify({a,b}));
          }
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          if(process.env.MIDAD_PREVIEW && theme==='light' && [390,1440].includes(width))
            await page.screenshot({path:process.env.MIDAD_PREVIEW+'/'+route+width+'.png'});
        }
      }
      console.log('PASS',route);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
