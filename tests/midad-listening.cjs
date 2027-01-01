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
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    await page.goto(url+'/#memo');
    const f=page.frameLocator('iframe.frame:not([hidden])');
    await f.locator('#contentSelect').selectOption('oral');
    const source='سند اصطناعي للاختبار. '.repeat(55)+'<b>النهاية</b>';
    await f.locator('#customTitle').fill('حصة تجريبية');
    await f.locator('#sourceAttribution').fill('مصدر تجريبي');
    await f.locator('#sourceText').fill(source);
    assert.equal(await f.locator('#listeningPlan').inputValue(),'general');
    await f.locator('#listeningPlan').selectOption('guided');
    await f.locator('#generateBtn').click();
    const table=f.locator('#memoTableBody');
    assert.equal(await table.locator('tr').count(),3);
    const txt=await table.innerText();
    for(const t of ['قبل الاستماع','أثناء الاستماع','بعد الاستماع','مصدر تجريبي','س [تحليل]'])assert.ok(txt.includes(t),t);
    assert.doesNotMatch(txt,/تثبيت|القراءة الموجّهة/);
    await f.locator('#listeningText summary').click();
    assert.equal(await f.locator('#listeningBody').textContent(),source);
    assert.equal(await f.locator('#listeningBody b').count(),0);
    await page.locator('#memoSave').click();
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('almanara-v02-saves'))[0].state);
    assert.equal((await read()).listeningSource,source);
    const dl=page.waitForEvent('download');
    await f.locator('#exportWord').click();
    const word=await dl;
    assert.match(word.suggestedFilename(),/\.docx$/i);
    if(process.env.MIDAD_TEST_WORD)await word.saveAs(process.env.MIDAD_TEST_WORD);
    await page.reload();
    await f.locator('#listeningText summary').waitFor();
    assert.equal(await f.locator('#listeningBody').textContent(),source);
    assert.deepEqual(errors,[]);
    console.log('PASS guided listening, save, reload and DOCX');
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
