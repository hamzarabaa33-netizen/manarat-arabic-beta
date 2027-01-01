const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const results=[];
  try{
    const page=await browser.newPage();
    for(const theme of ['light','dark'])for(const width of [360,390,412,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      await page.goto(url+'/#studio');await page.locator('#boot').waitFor({state:'hidden'});
      if(await page.evaluate(()=>document.documentElement.dataset.theme)!==theme)await page.locator('#themeToggle').click();
      const frame=page.frameLocator('iframe[title="الاستخراج والمساعد المحلي"]');
      await frame.locator('#domainReview').waitFor();
      assert.equal(await frame.locator('#domainReview option').count(),8);
      const size=await frame.locator('html').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,theme:el.dataset.theme}));
      assert.ok(size.scroll<=size.client+1,JSON.stringify({width,theme,...size}));
      assert.equal(size.theme,theme);results.push({width,theme,overflow:size.scroll-size.client});
      if(process.env.MIDAD_EVIDENCE_DIR&&[390,1440].includes(width)){
        fs.mkdirSync(process.env.MIDAD_EVIDENCE_DIR,{recursive:true});
        await page.screenshot({path:path.join(process.env.MIDAD_EVIDENCE_DIR,'studio-'+theme+'-'+width+'.png')});
      }
    }
    if(process.env.MIDAD_EVIDENCE_DIR)fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,'studio-visual.json'),JSON.stringify(results,null,2));
    console.log('PASS studio RTL and themes',JSON.stringify(results));
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
