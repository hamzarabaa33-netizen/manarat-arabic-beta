const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if(!process.env.MIDAD_TEST_PDF&&!process.env.MIDAD_SAMPLE_DIR)throw Error('Set MIDAD_TEST_PDF or MIDAD_SAMPLE_DIR');
(async()=>{
  const root=path.resolve(__dirname,'..'),file=process.env.MIDAD_TEST_PDF?
    path.resolve(process.env.MIDAD_TEST_PDF):path.resolve(process.env.MIDAD_SAMPLE_DIR,'lesson-synthetic.pdf');
  const relative=path.relative(root,file).split(path.sep).join('/');
  if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Sample must be inside the workspace');
  const bytes=fs.readFileSync(file);assert.ok(bytes.includes(Buffer.from('/Width 2480 /Height 3508')));
  const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const p=await browser.newPage();await p.goto(url);
    const result=await p.evaluate(async ({relative,preview})=>{
      await new Promise((resolve,reject)=>{
        const s=document.createElement('script');s.src='/vendor/pdfjs/pdf.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s);
      });
      const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';
      const doc=await lib.getDocument('/'+relative).promise,page=await doc.getPage(1);
      const v=page.getViewport({scale:1.2}),canvas=document.createElement('canvas');
      canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);
      const ctx=canvas.getContext('2d');await page.render({canvasContext:ctx,viewport:v}).promise;
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let dark=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]<150&&pixels[i+1]<150&&pixels[i+2]<150)dark++;
      return {pages:doc.numPages,width:v.width,height:v.height,dark,
        ...(preview?{image:canvas.toDataURL('image/png').split(',')[1]}:{})};
    },{relative,preview:!!process.env.MIDAD_PDF_PREVIEW});
    assert.ok(result.pages>=1&&result.dark>1000);
    assert.ok(Math.abs(result.width/result.height-595/842)<0.01);
    if(result.image)fs.writeFileSync(process.env.MIDAD_PDF_PREVIEW,Buffer.from(result.image,'base64'));
    console.log('PASS PDF.js A4 render, print raster 2480 × 3508, pages',result.pages);
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
