const {chromium}=require('playwright'),{serve}=require('./local-server.cjs');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const {server,url}=await serve(),browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:760}});await page.goto(url);
  const assets=['logo-light','logo-dark','logo-gold','logo-mono','symbol-gold','icon-192'];
  const base=url+'/docs/brand-2027/clean/';
  await page.setContent('<html lang="ar" dir="rtl"><style>body{margin:0;font:20px Tahoma;background:#f8fafc}main{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:16px}section{padding:14px;border:1px solid #b6bfcd;border-radius:12px;min-height:190px}section.dark{background:#0b142d;color:white}img{display:block;width:80%;height:130px;object-fit:contain;margin:12px auto}</style><h1 style="margin:18px">فحص شفافية أصول مداد</h1><main>'+
   assets.map(a=>'<section class="'+(['logo-dark','symbol-gold','icon-192'].includes(a)?'dark':'')+'">'+a+'<img src="'+base+a+'.png"></section>').join('')+'</main></html>');
  const alpha=await page.evaluate(async()=>Promise.all([...document.images].map(async img=>{
   await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
   const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,1,1).data[3];
  })));
  assert.ok(alpha.every(a=>a===0),'transparent corners');
  const out=path.resolve('docs/evidence/midad-03');fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,'12-brand-transparency.png'),fullPage:true});
  console.log('PASS transparent asset corners on light and dark backgrounds');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
