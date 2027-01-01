// Generates synthetic teaching examples and actual mobile dark screenshots.
const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if(!process.env.MIDAD_SAMPLE_DIR||!process.env.MIDAD_EVIDENCE_DIR)throw Error('Set sample and evidence directories');
const samples=path.resolve(process.env.MIDAD_SAMPLE_DIR);
const evidence=path.resolve(process.env.MIDAD_EVIDENCE_DIR,'mobile-dark');
(async()=>{
  fs.mkdirSync(samples,{recursive:true});fs.mkdirSync(evidence,{recursive:true});
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
    if(!localStorage.getItem('almanara-v02-settings'))
      localStorage.setItem('almanara-v02-settings',JSON.stringify({teacher:'الأستاذ',school:'مؤسسة تدريبية',font:'Simplified Arabic'}));
  });
  try{
    const p=await context.newPage();
    p.on('pageerror',e=>console.error('PAGE ERROR',e.message));
    p.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text())});
    await p.goto(url+'/#memo');
    await p.locator('#boot').waitFor({state:'hidden'});
    const memo=p.frameLocator('iframe[title="محرر المذكرات"]');
    await memo.locator('#generateBtn').click();
    await memo.locator('#docTitle').fill('مذكرة تجريبية — التعاون في المدرسة');
    await memo.locator('#docOutcome').fill('الكفاءة المستهدفة: يقرأ المتعلم نصًا ويحدد فكرته العامة.');
    await memo.locator('#memoTableBody').evaluate(body=>{
      const rows=[
        [['الوضعية الانطلاقية','5 دقائق'],['يناقش المتعلمون معنى التعاون.'],['الحوار'],['يقدم مثالًا.']],
        [['بناء التعلمات','47 دقيقة'],['يقرأ المتعلم النص قراءة واعية.','يحدد الفكرة العامة ويعللها.'],['القراءة الموجهة'],['يستدل من النص.']],
        [['التقويم','8 دقائق'],['يكتب المتعلم جملة عن التعاون.'],['عمل فردي'],['يوظف الفكرة.']]
      ];
      for(const cell of body.querySelectorAll('[data-row]')){
        cell.replaceChildren(...rows[Number(cell.dataset.row)][Number(cell.dataset.col)].map(text=>{
          const d=document.createElement('div');d.textContent=text;return d;
        }));
      }
      body.querySelector('[data-row]').dispatchEvent(new Event('input',{bubbles:true}));
    });
    for(const [id,name] of [['exportWord','lesson-synthetic.docx'],['exportPdf','lesson-synthetic.pdf']]){
      console.log('Export',id);
      const download=p.waitForEvent('download',{timeout:60000});
      await memo.locator('#'+id).click({force:true});
      let file;try{file=await download}catch(e){
        console.error('Export diagnostic',await memo.locator('body').innerText().then(s=>s.slice(-1200)));throw e
      }
      await file.saveAs(path.join(samples,name));
    }
    assert.equal(fs.readFileSync(path.join(samples,'lesson-synthetic.docx')).subarray(0,2).toString(),'PK');
    assert.equal(fs.readFileSync(path.join(samples,'lesson-synthetic.pdf')).subarray(0,4).toString(),'%PDF');
    await memo.locator('[data-row="1"][data-col="1"]').fill(
      Array.from({length:100},(_,i)=>'نشاط تدريبي رقم '+(i+1)+' يراجعه الأستاذ مع المتعلمين.').join('\n'));
    const longDownload=p.waitForEvent('download',{timeout:120000});
    await memo.locator('#exportWord').click({force:true});
    await (await longDownload).saveAs(path.join(samples,'lesson-long-synthetic.docx'));
    await p.goto(url+'/#exams');
    const exam=p.frameLocator('iframe[title="الفروض والاختبارات"]');
    await exam.locator('#simpleSample').click();
    await exam.locator('#aiPrint').click({force:true});
    await p.locator('iframe[title="معاينة A4"]').waitFor();
    await p.setViewportSize({width:390,height:844});
    await p.locator('#themeToggle').click();
    for(const route of ['dashboard','memo','print','bank','grade','resources','archive','library','settings','splash']){
      await p.goto(url+'/#'+route);await p.locator('#boot').waitFor({state:'hidden'});
      if(['memo','print','grade','resources','library'].includes(route))
        await p.locator('iframe.frame:not([hidden])').waitFor();
      await p.waitForTimeout(600);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route);
      await p.screenshot({path:path.join(evidence,route+'.png')});
    }
    console.log('PASS synthetic DOCX/PDF and 10 mobile dark previews');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
