const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage();await page.goto(url+'/memo-editor.html');
    await page.locator('#contentSelect').selectOption('oral');
    await page.locator('#sourceText').fill('القراءة غذاء العقل. نص تجريبي للمراجعة.');
    await page.locator('#listeningPlan').selectOption('guided');
    await page.locator('#generateBtn').click();await page.locator('#exportTextPdf').waitFor({state:'attached'});
    await page.evaluate(()=>{window.print=()=>{window.__printed=true}});
    await page.locator('#exportTextPdf').click({force:true});assert.ok(await page.evaluate(()=>window.__printed));
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
    if(process.env.MIDAD_TEST_TEXT_PDF)fs.writeFileSync(process.env.MIDAD_TEST_TEXT_PDF,pdf);
    await page.addScriptTag({url:url+'/vendor/pdfjs/pdf.min.js'});
    const result=await page.evaluate(async data=>{
      pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const doc=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false}).promise;
      let text='';for(let i=1;i<=doc.numPages;i++)text+=(await (await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
      const pages=doc.numPages;await doc.destroy();return {text,pages};
    },pdf.toString('base64'));
    assert.match(result.text,/[\u0600-\u06FF]/u);assert.ok(result.pages>=1);
    console.log('PASS native print to searchable Arabic PDF, pages',result.pages,'bytes',pdf.length);
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
