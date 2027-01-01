const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage();await page.goto(url+'/memo-editor.html');
    const cases={written_comprehension:'يستنتج المقاصد',reading_general:'يقرأ النص',
      writing:'مسودة',integration:'الموارد المدروسة',assessment:'الصعوبة',project:'المهام'};
    for(const [kind,expected] of Object.entries(cases)){
      await page.locator('#contentSelect').selectOption(kind);
      await page.locator('#customTitle').fill('عنوان تجريبي');
      await page.locator('#sourceText').fill('سند اصطناعي للمراجعة.');
      await page.locator('#generateBtn').click();
      if(await page.locator('#dialog').count()){} // Existing editor handles replacement confirmation.
      const body=await page.locator('#memoTableBody').innerText();
      assert.ok(body.includes(expected),kind+' missing '+expected);
    }
    await page.goto(url+'/#memo');
    const memo=page.frameLocator('iframe[title="محرر المذكرات"]');
    await memo.locator('[data-mode="creative"]').click();
    await page.waitForURL('**/#studio');
    await page.frameLocator('iframe[title="الاستخراج والمساعد المحلي"]').locator('#ask').waitFor();
    console.log('PASS six distinct pedagogical templates in the editor');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
