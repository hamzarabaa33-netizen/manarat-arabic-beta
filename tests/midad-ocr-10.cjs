const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function distance(a,b){
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next}
  return row[b.length];
}
const clean=s=>s.normalize('NFC').replace(/\s+/gu,' ').trim();
const basic=s=>clean(s).replace(/[\u064B-\u065F\u0670\u0640]/gu,'');
function metrics(ref,out){
  const r=clean(ref),o=clean(out),a=basic(ref),b=basic(out);
  return {cer:distance([...r],[...o])/[...r].length,wer:distance(r.split(' '),o.split(' '))/r.split(' ').length,
    undiacritizedCer:distance([...a],[...b])/[...a].length};
}
(async()=>{
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  if(process.env.MIDAD_OCR_AR_DATA){
    const original=server.listeners('request')[0];server.removeListener('request',original);
    server.on('request',(req,res)=>{
      if(req.url==='/vendor/ocr/ara.traineddata'){
        res.writeHead(200,{'content-type':'application/octet-stream'});fs.createReadStream(process.env.MIDAD_OCR_AR_DATA).pipe(res);
      }else original(req,res);
    });
  }
  const results=[];
  try{
    const maker=await browser.newPage();
    const refs=['القراءة غذاء العقل. يساعد الكتاب على توسيع المعرفة.','قَرَأَ الطَّالِبُ النَّصَّ بِتَأَنٍّ، ثُمَّ نَاقَشَ مَعْنَاهُ.','في المكتبة 123 كتابًا، وتوجد فيها مصادر متنوعة.'];
    const images=[];
    for(let i=0;i<refs.length;i++){
      const data=await maker.evaluate(({ref,i})=>{
        const c=document.createElement('canvas');c.width=1200;c.height=450;const x=c.getContext('2d');
        x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';x.font=(i===2?'30':'48')+'px Tahoma';x.direction='rtl';x.textAlign='right';
        x.save();if(i===2){x.translate(0,20);x.rotate(-.025);x.globalAlpha=.7}x.fillText(ref,1100,180);x.restore();
        if(i===2){for(let n=0;n<300;n++){x.fillStyle='#bbb';x.fillRect((n*137)%1200,(n*83)%450,1,1)}}
        return c.toDataURL('image/png').split(',')[1];
      },{ref:refs[i],i});
      images.push(Buffer.from(data,'base64'));
    }
    const page=await browser.newPage();await page.goto(url+'/local-studio.html');
    async function extract(){
      await page.locator('#extract').click();
      try{
        await page.waitForFunction(()=>!document.querySelector('#review').hidden||
          document.querySelector('#ocrStatus').textContent.startsWith('تعذر الاستخراج'),null,{timeout:120000});
        if(!await page.locator('#review').isVisible())throw Error('OCR failed');
      }
      catch(e){throw Error('Extraction status: '+await page.locator('#ocrStatus').innerText()+' '+e.message)}
    }
    for(let i=0;i<images.length;i++){
      await page.locator('#ocrFile').setInputFiles({name:'arabic-'+i+'.png',mimeType:'image/png',buffer:images[i]});
      const start=Date.now();await extract();
      const out=await page.locator('#reviewText').inputValue();
      results.push({case:'image-'+i,reference:refs[i],output:out,ms:Date.now()-start,...metrics(refs[i],out)});
      assert.ok(out.trim().length>5);
    }
    const french='La lecture enrichit les connaissances. 123';
    const fr=await maker.evaluate(text=>{const c=document.createElement('canvas');c.width=1200;c.height=300;
      const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,1200,300);x.fillStyle='black';x.font='48px Arial';x.fillText(text,60,130);
      return c.toDataURL('image/png').split(',')[1]},french);
    await page.locator('#ocrLang').selectOption('fra');
    await page.locator('#ocrFile').setInputFiles({name:'fr.png',mimeType:'image/png',buffer:Buffer.from(fr,'base64')});
    const frStart=Date.now();await extract();const frOut=await page.locator('#reviewText').inputValue();
    results.push({case:'french',reference:french,output:frOut,ms:Date.now()-frStart,...metrics(french,frOut)});
    assert.ok(frOut.includes('123'));await page.locator('#ocrLang').selectOption('ara');
    await page.locator('#ocrFile').setInputFiles({name:'cancel.png',mimeType:'image/png',buffer:images[0]});
    await page.locator('#extract').click();await page.locator('#cancel').click();
    assert.match(await page.locator('#ocrStatus').innerText(),/أُلغي/);
    // Two scanned pages and a text PDF exercise both branches.
    await maker.setContent('<html><body style="margin:0">'+images.slice(0,2).map(b=>'<img style="display:block;width:95%;page-break-after:always" src="data:image/png;base64,'+b.toString('base64')+'">').join('')+'</body></html>');
    const scanned=await maker.pdf({format:'A4'});
    await page.locator('#ocrFile').setInputFiles({name:'scan.pdf',mimeType:'application/pdf',buffer:scanned});
    await extract();
    assert.match(await page.locator('#pageNumber').innerText(),/من 2/);
    await page.locator('#approved').check();await page.locator('#next').click();await page.locator('#approved').check();
    await page.locator('#sourceTitle').fill('مصدر اختباري');await page.locator('#saveBook').click();
    await page.waitForFunction(()=>document.querySelector('#ocrStatus').textContent.includes('حُفظت'));
    await page.locator('#saveBook').click();
    await page.waitForFunction(()=>document.querySelector('#ocrStatus').textContent.includes('بالفعل'));
    const saved=await page.evaluate(()=>MidadStorage.books.all());assert.equal(saved.length,1);assert.equal(saved[0].pages.length,2);
    await page.locator('details summary').click();
    await page.locator('#bankQuestion').fill('ما أثر القراءة في تنمية المعرفة؟');
    await page.locator('#bankAnswer').fill('تنمي المعرفة.');
    const reviewed=await page.locator('#reviewText').inputValue();
    await page.locator('#bankQuote').fill(reviewed.slice(0,12));await page.locator('#saveQuestion').click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('manara_exam_bank_v024')).length),1);
    await maker.setContent('<html dir="rtl"><body style="font:30px Tahoma">القراءة نافذة المعرفة.</body></html>');
    const textual=await maker.pdf({format:'A4'});
    await page.locator('#ocrFile').setInputFiles({name:'text.pdf',mimeType:'application/pdf',buffer:textual});
    await extract();
    assert.ok((await page.locator('#reviewText').inputValue()).length>5);
    if(process.env.MIDAD_EVIDENCE_DIR){fs.mkdirSync(process.env.MIDAD_EVIDENCE_DIR,{recursive:true});
      fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,process.env.MIDAD_OCR_AR_DATA?'ocr-cer-wer-best.json':'ocr-cer-wer.json'),JSON.stringify(results,null,2))}
    console.log('PASS real OCR, scanned and text PDFs, reviewed storage and deduplication',JSON.stringify(results));
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
