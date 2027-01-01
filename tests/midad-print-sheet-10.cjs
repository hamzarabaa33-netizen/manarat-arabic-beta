const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
if(!process.env.MIDAD_PRINT_SHEET)throw Error('Set MIDAD_PRINT_SHEET');
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage();
    await page.setContent(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
      <style>@page{size:A4 portrait;margin:15mm}body{font:18pt Tahoma,Arial,sans-serif;color:#111}
      h1{font-size:22pt;border-bottom:2px solid #111}table{border-collapse:collapse;width:100%}
      th,td{border:1px solid #555;padding:12px}th{background:#ddd}.ruler{height:25mm;border:1px solid #111;margin:10mm 0}
      .gray{height:15mm;background:linear-gradient(to left,#111,#777,#ddd);border:1px solid #555}
      </style><h1>مداد — صفحة اختبار الطباعة A4</h1>
      <p>بيانات اصطناعية للمراجعة. لا تتضمن أسماء أو بيانات تلاميذ.</p>
      <p>قَرَأَ الطَّالِبُ النَّصَّ بِتَأَنٍّ، ثُمَّ نَاقَشَ مَعْنَاهُ. الأرقام ١٢٣ و123.</p>
      <table><tr><th>المرحلة</th><th>النشاط</th><th>التقويم</th></tr>
      <tr><td>قبل الاستماع</td><td>تهيئة الموضوع</td><td>سؤال تمهيدي</td></tr>
      <tr><td>أثناء الاستماع</td><td>تحديد الفكرة</td><td>قرينة مسموعة</td></tr>
      <tr><td>بعد الاستماع</td><td>إنتاج شفوي</td><td>مراجعة الأداء</td></tr></table>
      <div class="ruler">حدود وهوامش الصفحة</div><div class="gray"></div>
      <p>راجع وضوح الحروف والتشكيل والحدود والتدرج الرمادي.</p></html>`);
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
    await page.goto(url);await page.addScriptTag({url:url+'/vendor/pdfjs/pdf.min.js'});
    const check=await page.evaluate(async ({data,render})=>{
      pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';
      const doc=await pdfjsLib.getDocument({data:Uint8Array.from(atob(data),c=>c.charCodeAt(0)),isEvalSupported:false}).promise;
      const p=await doc.getPage(1),v=p.getViewport({scale:1}),result={pages:doc.numPages,ratio:v.width/v.height};
      if(render){const big=p.getViewport({scale:300/72}),c=document.createElement('canvas');c.width=Math.ceil(big.width);c.height=Math.ceil(big.height);
        await p.render({canvasContext:c.getContext('2d'),viewport:big}).promise;result.png=c.toDataURL('image/png').split(',')[1]}
      return result;
    },{data:pdf.toString('base64'),render:!!process.env.MIDAD_PRINT_PNG});
    assert.equal(check.pages,1);assert.ok(Math.abs(check.ratio-210/297)<.01);
    fs.writeFileSync(process.env.MIDAD_PRINT_SHEET,pdf);console.log('PASS one-page synthetic A4 print sheet',pdf.length);
    if(check.png)fs.writeFileSync(process.env.MIDAD_PRINT_PNG,Buffer.from(check.png,'base64'));
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
