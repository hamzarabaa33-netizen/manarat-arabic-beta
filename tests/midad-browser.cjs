// Run with playwright installed and CHROME_PATH set to a local Chrome executable.
// Uses an isolated browser context and synthetic data only.
const {chromium}=require('playwright');
const {serve}=require('./local-server.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const out=path.resolve(process.env.MIDAD_EVIDENCE_DIR || 'docs/evidence/midad-03');
const results=[];
async function main(){
  const {server,url}=await serve();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const go=async route=>{await page.goto(url+'/#'+route);await page.locator('#boot').waitFor({state:'hidden'});await page.waitForTimeout(250)};
  const frame=title=>page.frameLocator('iframe[title="'+title+'"]');
  const shot=async name=>{fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')})};
  try{
    await go('dashboard');
    const legacy={data:{level:'الرابعة متوسط'},teacherChoice:{},skills:[],request:'مسودة اختبار قديمة',topic:'',paper:'<h2>مسودة قديمة</h2>',correction:'',output:true,font:'simplified'};
    await page.evaluate(x=>localStorage.setItem('almanara_exam_lab_v023_qa',JSON.stringify(x)),legacy);
    await go('exams');
    await page.waitForFunction(()=>{const d=document.querySelector('iframe[title="الفروض والاختبارات"]')?.contentDocument;
      return d?.readyState==='complete'&&d.URL.includes('exam-lab-v026.html')});
    const exam=frame('الفروض والاختبارات');
    await exam.locator('#simpleSample').waitFor();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('midad_exam_lab_v026_qa')).request),'مسودة اختبار قديمة');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('almanara_exam_lab_v023_qa')).request),'مسودة اختبار قديمة');
    results.push('PASS legacy copy and isolation');
    await exam.locator('#simpleSample').click();
    await page.locator('#examArchiveSave').click();
    assert.equal(await exam.locator('#paper .question').count(),7);
    await exam.locator('#simpleRestore').click();
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('manara_exam_docs_v024')||'[]').length));
    await exam.locator('#aiPrint').click({force:true});
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(()=>location.hash),'#print');
    await frame('معاينة A4').locator('#printContent').waitFor({state:'attached'});
    await frame('معاينة A4').locator('.paper-body').first().waitFor();
    try{await page.waitForFunction(()=>document.querySelector('iframe[title="معاينة A4"]')?.contentDocument?.querySelector('#printContent')?.textContent.length>100,null,{timeout:5000})}
    catch(e){console.log('Print diagnostic',await page.evaluate(()=>{
      const f=document.querySelector('iframe[title="معاينة A4"]'),d=f?.contentDocument;
      return {raw:localStorage.getItem('manara_print_job_v023')?.slice(0,500),html:d?.querySelector('#printContent')?.innerHTML.slice(0,500),
        status:d?.querySelector('#status')?.textContent,fields:document.querySelector('#printFields')?.childElementCount,
        url:d?.URL,render:typeof f?.contentWindow?.MIDAD_RENDER_PRINT};
    }));throw e}
    assert.ok((await frame('معاينة A4').locator('#printContent').textContent()).length>100);
    const printField=page.locator('#printFields textarea').first();
    const originalHeading=await printField.inputValue();
    await printField.fill('ترويسة تجريبية معدلة');
    await frame('معاينة A4').locator('.paper-body').first().getByText('ترويسة تجريبية معدلة').waitFor();
    assert.ok(await page.evaluate(()=>localStorage.getItem('midad-print-edits-v1')));
    await printField.fill(originalHeading);
    await frame('معاينة A4').locator('.paper-body').first().getByText(originalHeading,{exact:true}).waitFor();
    results.push('PASS exam sample, save, restore, A4');
    await go('memo');const memo=frame('محرر المذكرات');
    await memo.locator('#generateBtn').click();await page.locator('#memoSave').click();
    await memo.locator('#lessonStages > summary').click();
    await memo.locator('#lessonStageCards textarea').first().fill('نشاط تجريبي يراجعه الأستاذ.');
    assert.ok((await memo.locator('[data-row="0"][data-col="1"]').innerText()).includes('نشاط تجريبي'));
    await memo.locator('#lessonStages > summary').click();
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('almanara-v02-saves')||'[]').length));
    const downloadPromise=page.waitForEvent('download');
    await memo.locator('#exportWord').click({force:true});
    const word=await downloadPromise;assert.ok(word.suggestedFilename().endsWith('.docx'));
    results.push('PASS memo generation, save and DOCX download');
    await go('bank');await page.locator('#bankAdd').click();
    await page.locator('#qText').fill('ما الفكرة العامة للنص التدريبي؟');
    await page.locator('#qAnswer').fill('التعاون بين أفراد المجموعة.');
    await page.locator('#questionForm button').click();
    assert.equal(await page.locator('#bankList .tile').count(),1);
    await page.locator('[data-bank=insert]').click();
    await frame('الفروض والاختبارات').locator('#paper .question').first().waitFor();
    assert.ok((await frame('الفروض والاختبارات').locator('#paper').textContent()).includes('ما الفكرة العامة للنص التدريبي'));
    results.push('PASS bank add and insertion');
    await go('bank');
    const chooser=page.waitForEvent('filechooser');await page.locator('#bankImport').click();
    await (await chooser).setFiles({name:'bank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'midad-bank-v1',questions:[{id:'fixture-2',q:'علل اختيار عنوان مناسب للنص',domain:'فهم',answer:'إجابة تدريبية'}]}))});
    await page.waitForTimeout(250);assert.equal(await page.locator('#bankList .tile').count(),2);
    results.push('PASS bank import');
    await go('library');const library=frame('المكتبة الرقمية');
    await library.locator('#bookFile').setInputFiles({name:'كتاب تدريبي.txt',mimeType:'text/plain',buffer:Buffer.from('التضامن الإنساني قيمة مهمة. تعاون الأطفال على تنظيف المدرسة وحماية البيئة. '.repeat(35))});
    await library.locator('#bookTitle').fill('كتاب تدريبي');
    await library.locator('#importBook').click();await page.waitForTimeout(500);
    assert.ok(await page.evaluate(async()=> (await MidadStorage.books.all()).length>0));
    await library.locator('#searchBooks').click();await page.waitForTimeout(300);
    results.push('PASS local TXT indexing and library search');
    const pdfSource=await context.newPage();
    await pdfSource.setContent('<html lang="ar" dir="rtl"><body>'+('<p>التعاون في المدرسة يساعد المتعلمين على إنجاز العمل.</p>').repeat(6)+'</body></html>');
    const samplePdf=await pdfSource.pdf({format:'A4'});await pdfSource.close();
    await library.locator('#bookFile').setInputFiles({name:'كتاب تدريبي.pdf',mimeType:'application/pdf',buffer:samplePdf});
    await library.locator('#bookTitle').fill('مرجع PDF تدريبي');
    await library.locator('#importBook').click();
    await page.waitForFunction(()=>document.querySelector('iframe[title="المكتبة الرقمية"]')?.contentDocument?.querySelector('#importStatus')?.textContent.includes('تمت فهرسة «مرجع PDF تدريبي»'));
    assert.ok((await page.evaluate(()=>MidadStorage.books.all())).some(b=>b.title==='مرجع PDF تدريبي'));
    results.push('PASS local PDF.js indexing');
    await page.route('http://127.0.0.1:9876/**',async r=>{
      const headers={'access-control-allow-origin':url,'access-control-allow-methods':'POST,OPTIONS',
        'access-control-allow-headers':'content-type,x-manara-token'};
      if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
      return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({teacherApprovalRequired:true,
        questionResults:[{questionId:'q1',awardedPoints:1.5,confidence:'medium',reason:'ذكر المتعلم فكرة التعاون.',
          evidenceQuote:'التعاون',criteria:[],needsReview:true}]})});
    });
    await go('grade');const grade=frame('التصحيح الذكي');
    await grade.locator('#midadGradeSetup > summary').click();
    await grade.locator('#endpoint').fill('http://127.0.0.1:9876');
    await grade.locator('#teacherToken').fill('synthetic-test-token');
    await grade.locator('#q1-prompt').fill('ما قيمة التعاون؟');
    await grade.locator('#q1-expected').fill('التعاون يساعد على إنجاز العمل.');
    await grade.locator('[data-answer-q=q1]').fill('التعاون يساعد على إنجاز العمل.');
    await grade.getByRole('button',{name:'اقتراح التصحيح'}).click();
    await grade.locator('#result-s1').waitFor();
    assert.equal(await grade.getByRole('button',{name:'اعتماد تصحيح هذا التلميذ'}).isDisabled(),true);
    await grade.locator('#midadGradeSetup > summary').click();
    await page.evaluate(()=>window.scrollTo(0,0));await page.locator('#toast').waitFor({state:'hidden'});
    await shot('05-ai-grading');
    await grade.locator('.review-check').check();
    await grade.getByRole('button',{name:'اعتماد تصحيح هذا التلميذ'}).click();
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('midad-correction-records-v1')||'[]').length));
    await grade.getByRole('button',{name:'تصحيح يدوي'}).click();
    await grade.locator('.review-check').check();
    assert.equal(await grade.getByRole('button',{name:'اعتماد تصحيح هذا التلميذ'}).isDisabled(),true);
    await grade.getByLabel('العلامة النهائية للسؤال 1').fill('2');
    await grade.getByRole('button',{name:'اعتماد تصحيح هذا التلميذ'}).click();
    results.push('PASS mocked grading, mandatory teacher approval and archive');
    await go('settings');
    await page.locator('#teacher').fill('أستاذ الاختبار');await page.locator('#settingsForm button').click();
    const backupPromise=page.waitForEvent('download');await page.locator('#backup').click();
    const backup=await backupPromise;assert.equal(backup.suggestedFilename(),'midad-backup.json');
    const data=JSON.parse(fs.readFileSync(await backup.path(),'utf8'));
    data.data.local['midad-test-import-v1']='{"test":true}';
    data.sha256=require('node:crypto').createHash('sha256').update(JSON.stringify(data.data)).digest('hex');
    const restoreChooser=page.waitForEvent('filechooser');await page.locator('#restore').click();
    await (await restoreChooser).setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.waitForFunction(()=>localStorage.getItem('midad-test-import-v1')!==null);
    results.push('PASS settings and backup download');
    // Evidence is captured after creating synthetic documents in this isolated context.
    await page.locator('#toast').waitFor({state:'hidden'});
    for(const [route,name] of [['dashboard','01-dashboard'],['memo','02-lesson-editor'],['print','03-a4-preview'],
      ['bank','04-question-bank'],['grade','05-ai-grading'],['resources','06-educational-sources'],
      ['archive','07-archive'],['library','08-digital-library'],['settings','09-settings'],['splash','10-splash'],
      ['exams','11-exam-lab']]){
      await go(route);
      if(['memo','grade','resources','library','exams','print'].includes(route))await page.locator('iframe.frame:not([hidden])').first().waitFor();
      await page.waitForTimeout(800);if(route!=='grade')await shot(name);
    }
    for(const width of [360,390,412,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      for(const theme of ['light','dark']){
        await page.evaluate(()=>location.hash='dashboard');await page.waitForTimeout(120);
        if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#themeToggle').click();
        for(const route of ['dashboard','memo','exams','print','bank','grade','resources','archive','library','settings','splash']){
          await page.evaluate(r=>location.hash=r,route);await page.waitForTimeout(90);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width+' '+theme+' '+route);
        }
      }
    }
    results.push('PASS all routes at six viewport widths in light/dark modes');
    assert.deepEqual(errors,[]);results.push('PASS no unhandled page errors');
    // A fresh context verifies installed service-worker navigation while offline.
    const off=await browser.newContext({viewport:{width:1024,height:800}});
    const p=await off.newPage();await p.goto(url);
    await p.evaluate(()=>navigator.serviceWorker.ready);
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:120000});
    await off.setOffline(true);
    await p.close();
    for(const route of ['dashboard','memo','exams','bank','archive','library']){
      const tab=await off.newPage();await tab.goto(url+'/#'+route);await tab.locator('#boot').waitFor({state:'hidden'});
      if(['memo','exams','library'].includes(route))await tab.locator('iframe.frame:not([hidden])').first().waitFor();
      await tab.close();
    }
    await off.close();results.push('PASS offline shell and local routes');
  }finally{
    console.log(results.join('\n'));console.log('Browser errors:',errors);
    await browser.close();server.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
