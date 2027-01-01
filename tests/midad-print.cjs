const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
  try{
    const page=await context.newPage();await page.goto(url+'/#memo');
    const memo=page.frameLocator('iframe[title="محرر المذكرات"]');
    await memo.locator('#generateBtn').click();
    await memo.locator('[data-row="0"][data-col="1"]').fill(('يقرأ المتعلم النص ويحدد الفكرة الأساسية ويعلل اختياره بالشواهد. ').repeat(180));
    await page.waitForTimeout(800);
    async function exportFile(id){
      const [file]=await Promise.all([
        page.waitForEvent('download',{timeout:120000}),memo.locator('#'+id).click()
      ]);
      return fs.readFileSync(await file.path());
    }
    const docx=await exportFile('exportWord');
    assert.equal(docx.subarray(0,2).toString(),'PK');
    assert.ok(docx.includes(Buffer.from('word/document.xml')));
    assert.ok(docx.includes(Buffer.from('يقرأ المتعلم النص')));
    const pdf=await exportFile('exportPdf');
    assert.ok(pdf.subarray(0,5).toString().startsWith('%PDF'));
    assert.ok(pdf.includes(Buffer.from('/Width 2480 /Height 3508')),'print-resolution raster');
    const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length;
    assert.ok(pages>1,'long memo should span multiple pages');
    const shortPdf=await page.pdf({format:'A4'});assert.ok(shortPdf.length>1000);
    const preview=await context.newPage();
    await preview.evaluate(()=>{}).catch(()=>{});
    await page.evaluate(()=>{
      localStorage.setItem('manara_print_job_v023',JSON.stringify({schema:'manara-a4-v1',
        blocks:Array.from({length:110},(_,i)=>({kind:'paragraph',text:'فقرة تدريبية رقم '+i+' — '+('يقرأ الأستاذ النص ويراجع تنسيق الصفحة. ').repeat(4)})),
        correctionBlocks:[],includeCorrection:false}));
    });
    await preview.goto(url+'/exam-print-v023.html');
    await preview.waitForFunction(()=>document.body.classList.contains('paged-ready'),null,{timeout:60000});
    assert.ok((await preview.locator('#printContent').textContent()).includes('109'));
    const visualPages=await preview.locator('.paper').count();
    const renderedText=await preview.locator('#pages').textContent();
    assert.ok(await preview.locator('.paper-body').evaluateAll(nodes=>nodes.every(n=>n.scrollHeight<=n.clientHeight+1)),'no clipped pages');
    assert.ok(visualPages>2&&renderedText.includes('109'),'all long-document content must be paginated');
    const printed=await preview.pdf({preferCSSPageSize:true,printBackground:true});
    const printPages=(printed.toString('latin1').match(/\/Type \/Page\b/g)||[]).length;
    assert.ok(printPages>=visualPages,'printed pages must include the whole preview');
    console.log('PASS long memo DOCX and PDF, pages',pages,'A4 preview pages',printPages);
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
