const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  for(let i=0;i<12;i++){
   const ctx=await browser.newContext(),p=await ctx.newPage();
   await p.goto(url+'/#dashboard');
   await p.evaluate(()=>localStorage.setItem('almanara_exam_lab_v023_qa',JSON.stringify({
    data:{level:'الرابعة متوسط'},teacherChoice:{},skills:[],request:'مسودة اختبار قديمة',
    topic:'',paper:'<h2>مسودة قديمة</h2>',correction:'',output:true,font:'simplified'
   })));
   await p.goto(url+'/#exams');
   await p.waitForFunction(()=>{const d=document.querySelector('iframe[title="الفروض والاختبارات"]')?.contentDocument;
    return d?.readyState==='complete'&&d.URL.includes('exam-lab-v026.html')});
   const exam=p.frameLocator('iframe[title="الفروض والاختبارات"]');
   await exam.locator('#simpleSample').click();await p.locator('#examArchiveSave').click();
   await exam.locator('#simpleRestore').click();
   await exam.locator('#aiPrint').click({force:true});
   try{
    await p.waitForFunction(()=>document.querySelector('iframe[title="معاينة A4"]')?.contentDocument?.querySelector('#printContent')?.textContent.length>100,null,{timeout:5000});
   }catch(e){
    console.log('Failure',i,await p.evaluate(()=>{
     const f=document.querySelector('iframe[title="معاينة A4"]'),d=f?.contentDocument;
     const exam=document.querySelector('iframe[title="الفروض والاختبارات"]')?.contentDocument;
     return {hash:location.hash,raw:localStorage.getItem('manara_print_job_v023')?.slice(0,500),
      examStatus:exam?.querySelector('#status')?.textContent,aiStatus:exam?.querySelector('#aiStatus')?.textContent,
      paper:exam?.querySelector('#paper')?.innerHTML.slice(0,300),
      handler:typeof exam?.querySelector('#aiPrint')?.onclick,embedded:exam?.documentElement.className,
      html:d?.querySelector('#printContent')?.innerHTML.slice(0,500),status:d?.querySelector('#status')?.textContent,
      render:typeof f?.contentWindow?.MIDAD_RENDER_PRINT};
    }));throw e;
   }
   await ctx.close();
  }
  console.log('PASS 12 repeated exam-to-print transitions');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
